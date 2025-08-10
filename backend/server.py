from fastapi import FastAPI, APIRouter, HTTPException, Depends
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, date, time, timedelta
from enum import Enum
import hashlib
import secrets

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI(title="Biashara360 Pay-as-You-Go System")

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Helper function to convert date to datetime for MongoDB
def convert_date_to_datetime(obj):
    if isinstance(obj, date) and not isinstance(obj, datetime):
        return datetime.combine(obj, time.min)
    return obj

# Enums for system status
class DeviceStatus(str, Enum):
    ACTIVE = "ACTIVE"
    LOCKED = "LOCKED"
    GRACE_PERIOD = "GRACE_PERIOD"
    SUSPENDED = "SUSPENDED"

class PaymentStatus(str, Enum):
    PENDING = "PENDING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    OVERDUE = "OVERDUE"

class UserRole(str, Enum):
    CUSTOMER = "CUSTOMER"
    ADMIN = "ADMIN"
    SUPPORT = "SUPPORT"

# Data Models
class Product(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    cost_price: float
    selling_price: float
    stock_quantity: int
    category: str = "General"
    expiry_date: Optional[date] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    
    def dict(self, *args, **kwargs):
        data = super().dict(*args, **kwargs)
        if data.get("expiry_date"):
            data["expiry_date"] = convert_date_to_datetime(data["expiry_date"])
        return data

class ProductCreate(BaseModel):
    name: str
    cost_price: float
    selling_price: float
    stock_quantity: int
    category: str = "General"
    expiry_date: Optional[date] = None

class ProductUpdate(BaseModel):
    name: Optional[str] = None
    cost_price: Optional[float] = None
    selling_price: Optional[float] = None
    stock_quantity: Optional[int] = None
    category: Optional[str] = None
    expiry_date: Optional[date] = None

class SaleItem(BaseModel):
    product_id: str
    product_name: str
    quantity: int
    unit_cost: float
    unit_price: float
    total_cost: float
    total_amount: float
    profit: float

class Sale(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    items: List[SaleItem]
    total_amount: float
    total_cost: float
    total_profit: float
    payment_method: str = "cash"
    customer_name: Optional[str] = None
    is_credit: bool = False
    timestamp: datetime = Field(default_factory=datetime.utcnow)

class SaleCreate(BaseModel):
    items: List[dict]  # {product_id, quantity}
    payment_method: str = "cash"
    customer_name: Optional[str] = None
    is_credit: bool = False

# Pay-as-You-Go System Models
class Customer(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    phone: str
    email: Optional[str] = None
    device_serial: Optional[str] = None
    registration_date: datetime = Field(default_factory=datetime.utcnow)
    status: DeviceStatus = DeviceStatus.ACTIVE
    payment_due_date: Optional[datetime] = None
    grace_period_days: int = 3
    total_payments_made: float = 0.0
    last_payment_date: Optional[datetime] = None
    lock_reason: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)

class CustomerCreate(BaseModel):
    name: str
    phone: str
    email: Optional[str] = None
    device_serial: Optional[str] = None
    grace_period_days: int = 3

class PaymentPlan(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    customer_id: str
    plan_name: str
    total_amount: float
    payment_frequency: str  # "daily", "weekly", "monthly"
    payment_amount: float
    start_date: datetime
    end_date: datetime
    payments_completed: int = 0
    payments_remaining: int
    status: str = "ACTIVE"
    created_at: datetime = Field(default_factory=datetime.utcnow)

class PaymentPlanCreate(BaseModel):
    customer_id: str
    plan_name: str
    total_amount: float
    payment_frequency: str
    payment_amount: float
    start_date: datetime
    end_date: datetime
    payments_remaining: int

class Payment(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    customer_id: str
    payment_plan_id: Optional[str] = None
    amount: float
    payment_method: str = "mpesa"
    reference: Optional[str] = None
    mpesa_receipt: Optional[str] = None
    status: PaymentStatus = PaymentStatus.PENDING
    due_date: Optional[datetime] = None
    paid_date: Optional[datetime] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    notes: Optional[str] = None

class PaymentCreate(BaseModel):
    customer_id: str
    amount: float
    payment_method: str = "mpesa"
    reference: Optional[str] = None
    due_date: Optional[datetime] = None
    notes: Optional[str] = None

class DeviceLock(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    customer_id: str
    device_serial: str
    lock_status: DeviceStatus
    lock_reason: str
    locked_at: Optional[datetime] = None
    unlock_scheduled_at: Optional[datetime] = None
    grace_period_end: Optional[datetime] = None
    manual_override: bool = False
    override_reason: Optional[str] = None
    override_by: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)

class AdminUser(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    username: str
    email: str
    role: UserRole
    password_hash: str
    created_at: datetime = Field(default_factory=datetime.utcnow)
    last_login: Optional[datetime] = None
    is_active: bool = True

class DashboardStats(BaseModel):
    today_sales: float
    today_profit: float
    today_transactions: int
    low_stock_products: List[Product]
    total_products: int
    products_near_expiry: List[Product]
    # Pay-as-you-go stats
    active_customers: int
    locked_customers: int
    grace_period_customers: int
    pending_payments: float
    overdue_payments: float

# Authentication and Security
def hash_password(password: str) -> str:
    """Hash password using secure method"""
    salt = secrets.token_bytes(32)
    pwdhash = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt, 100000)
    return salt.hex() + pwdhash.hex()

def verify_password(password: str, hashed: str) -> bool:
    """Verify password against hash"""
    try:
        salt = bytes.fromhex(hashed[:64])
        pwdhash = bytes.fromhex(hashed[64:])
        return pwdhash == hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt, 100000)
    except:
        return False

# Pay-as-You-Go Lock System
class PayGoLockSystem:
    def __init__(self):
        self.grace_periods = {
            "default": 3,  # days
            "first_time": 7,  # days for first-time customers
            "good_history": 5  # days for customers with good payment history
        }
    
    async def check_customer_status(self, customer_id: str) -> Dict[str, Any]:
        """Check customer's current status and determine if lock is needed"""
        try:
            customer = await db.customers.find_one({"id": customer_id})
            if not customer:
                return {"error": "Customer not found"}
            
            # Check for overdue payments
            overdue_payments = await db.payments.find({
                "customer_id": customer_id,
                "status": PaymentStatus.PENDING,
                "due_date": {"$lt": datetime.utcnow()}
            }).to_list(100)
            
            total_overdue = sum(payment.get("amount", 0) for payment in overdue_payments)
            
            # Determine if customer should be locked
            if overdue_payments:
                oldest_overdue = min(overdue_payments, key=lambda x: x.get("due_date", datetime.utcnow()))
                days_overdue = (datetime.utcnow() - oldest_overdue.get("due_date", datetime.utcnow())).days
                
                grace_period = customer.get("grace_period_days", 3)
                
                if days_overdue > grace_period:
                    # Should be locked
                    lock_status = DeviceStatus.LOCKED
                    lock_reason = f"Payment overdue by {days_overdue} days. Amount: KSh {total_overdue:.2f}"
                elif days_overdue > 0:
                    # In grace period
                    lock_status = DeviceStatus.GRACE_PERIOD
                    lock_reason = f"Grace period - {grace_period - days_overdue} days remaining"
                else:
                    lock_status = DeviceStatus.ACTIVE
                    lock_reason = None
            else:
                lock_status = DeviceStatus.ACTIVE
                lock_reason = None
            
            return {
                "customer_id": customer_id,
                "current_status": customer.get("status"),
                "recommended_status": lock_status,
                "lock_reason": lock_reason,
                "total_overdue": total_overdue,
                "overdue_payments_count": len(overdue_payments),
                "grace_period_days": customer.get("grace_period_days", 3)
            }
            
        except Exception as e:
            logging.error(f"Error checking customer status: {e}")
            return {"error": str(e)}
    
    async def lock_customer_device(self, customer_id: str, reason: str, admin_override: bool = False, admin_user: str = None) -> Dict[str, Any]:
        """Lock customer's device"""
        try:
            customer = await db.customers.find_one({"id": customer_id})
            if not customer:
                return {"error": "Customer not found"}
            
            # Update customer status
            await db.customers.update_one(
                {"id": customer_id},
                {
                    "$set": {
                        "status": DeviceStatus.LOCKED,
                        "lock_reason": reason,
                        "updated_at": datetime.utcnow()
                    }
                }
            )
            
            # Create device lock record
            device_lock = DeviceLock(
                customer_id=customer_id,
                device_serial=customer.get("device_serial", ""),
                lock_status=DeviceStatus.LOCKED,
                lock_reason=reason,
                locked_at=datetime.utcnow(),
                manual_override=admin_override,
                override_by=admin_user
            )
            
            await db.device_locks.insert_one(device_lock.dict())
            
            # TODO: Send actual lock command to device via IoT platform
            # For now, we'll log the action
            logging.info(f"Device locked for customer {customer_id}: {reason}")
            
            return {
                "success": True,
                "customer_id": customer_id,
                "status": DeviceStatus.LOCKED,
                "reason": reason,
                "locked_at": datetime.utcnow().isoformat()
            }
            
        except Exception as e:
            logging.error(f"Error locking device: {e}")
            return {"error": str(e)}
    
    async def unlock_customer_device(self, customer_id: str, reason: str = "Payment received") -> Dict[str, Any]:
        """Unlock customer's device after payment"""
        try:
            # Update customer status
            await db.customers.update_one(
                {"id": customer_id},
                {
                    "$set": {
                        "status": DeviceStatus.ACTIVE,
                        "lock_reason": None,
                        "updated_at": datetime.utcnow(),
                        "last_payment_date": datetime.utcnow()
                    }
                }
            )
            
            # Create unlock record
            device_lock = DeviceLock(
                customer_id=customer_id,
                device_serial="",
                lock_status=DeviceStatus.ACTIVE,
                lock_reason=reason,
                locked_at=None,
                unlock_scheduled_at=datetime.utcnow()
            )
            
            await db.device_locks.insert_one(device_lock.dict())
            
            # TODO: Send actual unlock command to device
            logging.info(f"Device unlocked for customer {customer_id}: {reason}")
            
            return {
                "success": True,
                "customer_id": customer_id,
                "status": DeviceStatus.ACTIVE,
                "unlocked_at": datetime.utcnow().isoformat()
            }
            
        except Exception as e:
            logging.error(f"Error unlocking device: {e}")
            return {"error": str(e)}
    
    async def process_payment_and_unlock(self, payment_id: str) -> Dict[str, Any]:
        """Process payment and unlock device if applicable"""
        try:
            payment = await db.payments.find_one({"id": payment_id})
            if not payment:
                return {"error": "Payment not found"}
            
            customer_id = payment["customer_id"]
            
            # Update payment status
            await db.payments.update_one(
                {"id": payment_id},
                {
                    "$set": {
                        "status": PaymentStatus.COMPLETED,
                        "paid_date": datetime.utcnow()
                    }
                }
            )
            
            # Update customer's total payments
            await db.customers.update_one(
                {"id": customer_id},
                {
                    "$inc": {"total_payments_made": payment["amount"]},
                    "$set": {"last_payment_date": datetime.utcnow()}
                }
            )
            
            # Check if device should be unlocked
            status_check = await self.check_customer_status(customer_id)
            if status_check.get("recommended_status") == DeviceStatus.ACTIVE:
                unlock_result = await self.unlock_customer_device(customer_id, f"Payment of KSh {payment['amount']:.2f} received")
                return {
                    "payment_processed": True,
                    "device_unlocked": unlock_result.get("success", False),
                    "customer_status": DeviceStatus.ACTIVE
                }
            else:
                return {
                    "payment_processed": True,
                    "device_unlocked": False,
                    "customer_status": status_check.get("recommended_status"),
                    "reason": status_check.get("lock_reason")
                }
                
        except Exception as e:
            logging.error(f"Error processing payment: {e}")
            return {"error": str(e)}
    
    async def run_daily_checks(self):
        """Run daily automated checks for all customers"""
        try:
            customers = await db.customers.find({"status": {"$ne": DeviceStatus.SUSPENDED}}).to_list(1000)
            
            lock_actions = []
            unlock_actions = []
            
            for customer in customers:
                status_check = await self.check_customer_status(customer["id"])
                current_status = customer.get("status")
                recommended_status = status_check.get("recommended_status")
                
                if current_status != recommended_status:
                    if recommended_status == DeviceStatus.LOCKED:
                        result = await self.lock_customer_device(
                            customer["id"],
                            status_check.get("lock_reason", "Payment overdue")
                        )
                        lock_actions.append(result)
                    elif recommended_status == DeviceStatus.ACTIVE and current_status == DeviceStatus.LOCKED:
                        # Only unlock if payments are up to date
                        if status_check.get("total_overdue", 0) == 0:
                            result = await self.unlock_customer_device(customer["id"], "Payments up to date")
                            unlock_actions.append(result)
            
            return {
                "checks_completed": len(customers),
                "devices_locked": len(lock_actions),
                "devices_unlocked": len(unlock_actions),
                "timestamp": datetime.utcnow().isoformat()
            }
            
        except Exception as e:
            logging.error(f"Error in daily checks: {e}")
            return {"error": str(e)}

# Initialize lock system
lock_system = PayGoLockSystem()

# Original Product endpoints (unchanged)
@api_router.post("/products", response_model=Product)
async def create_product(product: ProductCreate):
    product_dict = product.dict()
    product_obj = Product(**product_dict)
    await db.products.insert_one(product_obj.dict())
    return product_obj

@api_router.get("/products", response_model=List[Product])
async def get_products():
    products = await db.products.find().to_list(1000)
    return [Product(**product) for product in products]

@api_router.get("/products/{product_id}", response_model=Product)
async def get_product(product_id: str):
    product = await db.products.find_one({"id": product_id})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    return Product(**product)

@api_router.put("/products/{product_id}", response_model=Product)
async def update_product(product_id: str, product_update: ProductUpdate):
    update_data = {k: v for k, v in product_update.dict().items() if v is not None}
    update_data["updated_at"] = datetime.utcnow()
    
    result = await db.products.update_one(
        {"id": product_id}, 
        {"$set": update_data}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Product not found")
    
    updated_product = await db.products.find_one({"id": product_id})
    return Product(**updated_product)

@api_router.delete("/products/{product_id}")
async def delete_product(product_id: str):
    result = await db.products.delete_one({"id": product_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Product not found")
    return {"message": "Product deleted successfully"}

# Original Sales endpoints (unchanged)
@api_router.post("/sales", response_model=Sale)
async def create_sale(sale: SaleCreate):
    # Get products for the sale
    sale_items = []
    total_amount = 0
    total_cost = 0
    total_profit = 0
    
    for item in sale.items:
        product = await db.products.find_one({"id": item["product_id"]})
        if not product:
            raise HTTPException(status_code=404, detail=f"Product {item['product_id']} not found")
        
        if product["stock_quantity"] < item["quantity"]:
            raise HTTPException(status_code=400, detail=f"Insufficient stock for {product['name']}")
        
        # Calculate amounts
        unit_cost = product["cost_price"]
        unit_price = product["selling_price"]
        quantity = item["quantity"]
        item_total_cost = unit_cost * quantity
        item_total_amount = unit_price * quantity
        item_profit = item_total_amount - item_total_cost
        
        sale_item = SaleItem(
            product_id=product["id"],
            product_name=product["name"],
            quantity=quantity,
            unit_cost=unit_cost,
            unit_price=unit_price,
            total_cost=item_total_cost,
            total_amount=item_total_amount,
            profit=item_profit
        )
        
        sale_items.append(sale_item)
        total_amount += item_total_amount
        total_cost += item_total_cost
        total_profit += item_profit
        
        # Update stock
        await db.products.update_one(
            {"id": product["id"]},
            {"$inc": {"stock_quantity": -quantity}, "$set": {"updated_at": datetime.utcnow()}}
        )
    
    # Create sale record
    sale_obj = Sale(
        items=sale_items,
        total_amount=total_amount,
        total_cost=total_cost,
        total_profit=total_profit,
        payment_method=sale.payment_method,
        customer_name=sale.customer_name,
        is_credit=sale.is_credit
    )
    
    await db.sales.insert_one(sale_obj.dict())
    return sale_obj

@api_router.get("/sales", response_model=List[Sale])
async def get_sales():
    sales = await db.sales.find().sort("timestamp", -1).to_list(100)
    return [Sale(**sale) for sale in sales]

# Pay-as-You-Go Customer Management
@api_router.post("/customers", response_model=Customer)
async def create_customer(customer: CustomerCreate):
    # Check if phone number already exists
    existing = await db.customers.find_one({"phone": customer.phone})
    if existing:
        raise HTTPException(status_code=400, detail="Customer with this phone number already exists")
    
    customer_obj = Customer(**customer.dict())
    await db.customers.insert_one(customer_obj.dict())
    return customer_obj

@api_router.get("/customers", response_model=List[Customer])
async def get_customers():
    customers = await db.customers.find().to_list(1000)
    return [Customer(**customer) for customer in customers]

@api_router.get("/customers/{customer_id}", response_model=Customer)
async def get_customer(customer_id: str):
    customer = await db.customers.find_one({"id": customer_id})
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    return Customer(**customer)

# Payment Plan Management
@api_router.post("/payment-plans", response_model=PaymentPlan)
async def create_payment_plan(plan: PaymentPlanCreate):
    # Verify customer exists
    customer = await db.customers.find_one({"id": plan.customer_id})
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    
    plan_obj = PaymentPlan(**plan.dict())
    await db.payment_plans.insert_one(plan_obj.dict())
    return plan_obj

@api_router.get("/payment-plans/{customer_id}")
async def get_customer_payment_plans(customer_id: str):
    plans = await db.payment_plans.find({"customer_id": customer_id}).to_list(100)
    return [PaymentPlan(**plan) for plan in plans]

# Payment Management
@api_router.post("/payments", response_model=Payment)
async def create_payment(payment: PaymentCreate):
    payment_obj = Payment(**payment.dict())
    await db.payments.insert_one(payment_obj.dict())
    return payment_obj

@api_router.post("/payments/{payment_id}/complete")
async def complete_payment(payment_id: str, mpesa_receipt: Optional[str] = None):
    """Mark payment as completed and process device unlock"""
    payment = await db.payments.find_one({"id": payment_id})
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")
    
    # Update payment with receipt if provided
    update_data = {
        "status": PaymentStatus.COMPLETED,
        "paid_date": datetime.utcnow()
    }
    if mpesa_receipt:
        update_data["mpesa_receipt"] = mpesa_receipt
    
    await db.payments.update_one({"id": payment_id}, {"$set": update_data})
    
    # Process unlock
    result = await lock_system.process_payment_and_unlock(payment_id)
    return result

@api_router.get("/payments/{customer_id}")
async def get_customer_payments(customer_id: str):
    payments = await db.payments.find({"customer_id": customer_id}).sort("created_at", -1).to_list(100)
    return [Payment(**payment) for payment in payments]

# Device Lock Management
@api_router.get("/device-status/{customer_id}")
async def get_device_status(customer_id: str):
    """Get current device status for customer"""
    status = await lock_system.check_customer_status(customer_id)
    return status

@api_router.post("/device-lock/{customer_id}")
async def lock_device_manual(customer_id: str, reason: str, admin_user: Optional[str] = None):
    """Manually lock a customer's device (admin only)"""
    result = await lock_system.lock_customer_device(customer_id, reason, admin_override=True, admin_user=admin_user)
    return result

@api_router.post("/device-unlock/{customer_id}")
async def unlock_device_manual(customer_id: str, reason: str = "Manual admin unlock"):
    """Manually unlock a customer's device (admin only)"""
    result = await lock_system.unlock_customer_device(customer_id, reason)
    return result

@api_router.post("/run-daily-checks")
async def run_daily_checks():
    """Run daily automated checks for all customers (admin only)"""
    result = await lock_system.run_daily_checks()
    return result

# Enhanced Dashboard with Pay-as-You-Go Stats
@api_router.get("/dashboard", response_model=DashboardStats)
async def get_dashboard():
    today = datetime.utcnow().date()
    today_start = datetime.combine(today, datetime.min.time())
    today_end = datetime.combine(today, datetime.max.time())
    
    # Original sales stats
    today_sales_cursor = db.sales.find({
        "timestamp": {"$gte": today_start, "$lte": today_end}
    })
    today_sales_list = await today_sales_cursor.to_list(1000)
    
    today_sales = sum(sale["total_amount"] for sale in today_sales_list)
    today_profit = sum(sale["total_profit"] for sale in today_sales_list)
    today_transactions = len(today_sales_list)
    
    # Low stock products
    low_stock_cursor = db.products.find({"stock_quantity": {"$lt": 5}})
    low_stock_list = await low_stock_cursor.to_list(1000)
    low_stock_products = [Product(**product) for product in low_stock_list]
    
    # Total products
    total_products = await db.products.count_documents({})
    
    # Products near expiry
    near_expiry_date = datetime.utcnow().date()
    expiry_threshold = convert_date_to_datetime(near_expiry_date + timedelta(days=7))
    
    near_expiry_cursor = db.products.find({
        "expiry_date": {"$lte": expiry_threshold, "$ne": None}
    })
    near_expiry_list = await near_expiry_cursor.to_list(1000)
    products_near_expiry = [Product(**product) for product in near_expiry_list]
    
    # Pay-as-You-Go stats
    active_customers = await db.customers.count_documents({"status": DeviceStatus.ACTIVE})
    locked_customers = await db.customers.count_documents({"status": DeviceStatus.LOCKED})
    grace_period_customers = await db.customers.count_documents({"status": DeviceStatus.GRACE_PERIOD})
    
    # Pending and overdue payments
    pending_payments_cursor = db.payments.find({"status": PaymentStatus.PENDING})
    pending_payments_list = await pending_payments_cursor.to_list(1000)
    pending_payments = sum(payment["amount"] for payment in pending_payments_list)
    
    overdue_payments_cursor = db.payments.find({
        "status": PaymentStatus.PENDING,
        "due_date": {"$lt": datetime.utcnow()}
    })
    overdue_payments_list = await overdue_payments_cursor.to_list(1000)
    overdue_payments = sum(payment["amount"] for payment in overdue_payments_list)
    
    return DashboardStats(
        today_sales=today_sales,
        today_profit=today_profit,
        today_transactions=today_transactions,
        low_stock_products=low_stock_products,
        total_products=total_products,
        products_near_expiry=products_near_expiry,
        active_customers=active_customers,
        locked_customers=locked_customers,
        grace_period_customers=grace_period_customers,
        pending_payments=pending_payments,
        overdue_payments=overdue_payments
    )

# Health check
@api_router.get("/")
async def root():
    return {"message": "Biashara360 Pay-as-You-Go System API is running"}

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()