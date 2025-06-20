from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
import uuid
from datetime import datetime, date, time

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Helper function to convert date to datetime for MongoDB
def convert_date_to_datetime(obj):
    if isinstance(obj, date) and not isinstance(obj, datetime):
        return datetime.combine(obj, time.min)
    return obj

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
        # Convert date to datetime for MongoDB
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

class DashboardStats(BaseModel):
    today_sales: float
    today_profit: float
    today_transactions: int
    low_stock_products: List[Product]
    total_products: int
    products_near_expiry: List[Product]

# Product endpoints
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

# Sales endpoints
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

# Dashboard endpoint
@api_router.get("/dashboard", response_model=DashboardStats)
async def get_dashboard():
    today = datetime.utcnow().date()
    today_start = datetime.combine(today, datetime.min.time())
    today_end = datetime.combine(today, datetime.max.time())
    
    # Today's sales stats
    today_sales_cursor = db.sales.find({
        "timestamp": {"$gte": today_start, "$lte": today_end}
    })
    today_sales_list = await today_sales_cursor.to_list(1000)
    
    today_sales = sum(sale["total_amount"] for sale in today_sales_list)
    today_profit = sum(sale["total_profit"] for sale in today_sales_list)
    today_transactions = len(today_sales_list)
    
    # Low stock products (less than 5 items)
    low_stock_cursor = db.products.find({"stock_quantity": {"$lt": 5}})
    low_stock_list = await low_stock_cursor.to_list(1000)
    low_stock_products = [Product(**product) for product in low_stock_list]
    
    # Total products
    total_products = await db.products.count_documents({})
    
    # Products near expiry (within 7 days)
    near_expiry_date = datetime.utcnow().date()
    from datetime import timedelta
    expiry_threshold = convert_date_to_datetime(near_expiry_date + timedelta(days=7))
    
    near_expiry_cursor = db.products.find({
        "expiry_date": {"$lte": expiry_threshold, "$ne": None}
    })
    near_expiry_list = await near_expiry_cursor.to_list(1000)
    products_near_expiry = [Product(**product) for product in near_expiry_list]
    
    return DashboardStats(
        today_sales=today_sales,
        today_profit=today_profit,
        today_transactions=today_transactions,
        low_stock_products=low_stock_products,
        total_products=total_products,
        products_near_expiry=products_near_expiry
    )

# Health check
@api_router.get("/")
async def root():
    return {"message": "Biashara360 API is running"}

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