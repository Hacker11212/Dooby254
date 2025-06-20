#!/usr/bin/env python3
import requests
import json
from datetime import datetime, timedelta
import unittest
import uuid
import os
from dotenv import load_dotenv
import sys

# Load environment variables
load_dotenv('/app/frontend/.env')

# Get the backend URL from environment variables
BACKEND_URL = os.environ.get('REACT_APP_BACKEND_URL')
if not BACKEND_URL:
    print("Error: REACT_APP_BACKEND_URL not found in environment variables")
    sys.exit(1)

API_URL = f"{BACKEND_URL}/api"
print(f"Using API URL: {API_URL}")

class BiasharaAPITest(unittest.TestCase):
    """Test suite for Biashara360 API endpoints"""
    
    def setUp(self):
        """Setup for each test - initialize test data containers"""
        self.test_products = []
        self.test_sales = []
    
    def tearDown(self):
        """Clean up after each test - delete test products and sales"""
        # We don't need to clean up as each test creates unique products
        pass
    
    def test_01_health_check(self):
        """Test API health check endpoint"""
        response = requests.get(f"{API_URL}/")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["message"], "Biashara360 API is running")
        print("✅ Health check endpoint working")
    
    def test_02_create_product(self):
        """Test creating a product"""
        # Create a product with all fields
        product_data = {
            "name": f"Test Product {uuid.uuid4()}",
            "cost_price": 100.0,
            "selling_price": 150.0,
            "stock_quantity": 50,
            "category": "Electronics",
            # MongoDB can't handle datetime.date objects directly, use string format
            "expiry_date": (datetime.now() + timedelta(days=90)).strftime("%Y-%m-%d")
        }
        
        response = requests.post(f"{API_URL}/products", json=product_data)
        self.assertEqual(response.status_code, 200)
        
        created_product = response.json()
        self.test_products.append(created_product)
        
        # Verify all fields were saved correctly
        self.assertEqual(created_product["name"], product_data["name"])
        self.assertEqual(created_product["cost_price"], product_data["cost_price"])
        self.assertEqual(created_product["selling_price"], product_data["selling_price"])
        self.assertEqual(created_product["stock_quantity"], product_data["stock_quantity"])
        self.assertEqual(created_product["category"], product_data["category"])
        self.assertEqual(created_product["expiry_date"], product_data["expiry_date"])
        
        # Verify ID was generated
        self.assertIsNotNone(created_product["id"])
        print("✅ Product creation working")
        
        # Create a product with minimum required fields
        min_product_data = {
            "name": f"Minimal Product {uuid.uuid4()}",
            "cost_price": 50.0,
            "selling_price": 75.0,
            "stock_quantity": 20
        }
        
        response = requests.post(f"{API_URL}/products", json=min_product_data)
        self.assertEqual(response.status_code, 200)
        
        created_min_product = response.json()
        self.test_products.append(created_min_product)
        
        # Verify default values were applied
        self.assertEqual(created_min_product["category"], "General")
        self.assertIsNone(created_min_product["expiry_date"])
        print("✅ Product creation with minimal fields working")
        
        return self.test_products
    
    def test_03_get_products(self):
        """Test retrieving all products"""
        # First create some test products
        test_products = self.test_02_create_product()
        
        # Get all products
        response = requests.get(f"{API_URL}/products")
        self.assertEqual(response.status_code, 200)
        
        products = response.json()
        self.assertIsInstance(products, list)
        
        # Verify our test products are in the list
        product_ids = [p["id"] for p in products]
        for test_product in test_products:
            self.assertIn(test_product["id"], product_ids)
        
        print("✅ Get all products working")
    
    def test_04_get_product_by_id(self):
        """Test retrieving a specific product by ID"""
        # First create a test product
        test_products = self.test_02_create_product()
        test_product = test_products[0]
        
        # Get the product by ID
        response = requests.get(f"{API_URL}/products/{test_product['id']}")
        self.assertEqual(response.status_code, 200)
        
        product = response.json()
        self.assertEqual(product["id"], test_product["id"])
        self.assertEqual(product["name"], test_product["name"])
        
        # Test with non-existent ID
        response = requests.get(f"{API_URL}/products/{uuid.uuid4()}")
        self.assertEqual(response.status_code, 404)
        
        print("✅ Get product by ID working")
    
    def test_05_update_product(self):
        """Test updating a product"""
        # First create a test product
        test_products = self.test_02_create_product()
        test_product = test_products[0]
        
        # Update the product
        update_data = {
            "name": f"Updated Product {uuid.uuid4()}",
            "selling_price": 200.0,
            "stock_quantity": 75
        }
        
        response = requests.put(f"{API_URL}/products/{test_product['id']}", json=update_data)
        self.assertEqual(response.status_code, 200)
        
        updated_product = response.json()
        self.assertEqual(updated_product["id"], test_product["id"])
        self.assertEqual(updated_product["name"], update_data["name"])
        self.assertEqual(updated_product["selling_price"], update_data["selling_price"])
        self.assertEqual(updated_product["stock_quantity"], update_data["stock_quantity"])
        
        # Fields not in update_data should remain unchanged
        self.assertEqual(updated_product["cost_price"], test_product["cost_price"])
        self.assertEqual(updated_product["category"], test_product["category"])
        
        # Test with non-existent ID
        response = requests.put(f"{API_URL}/products/{uuid.uuid4()}", json=update_data)
        self.assertEqual(response.status_code, 404)
        
        print("✅ Update product working")
    
    def test_06_delete_product(self):
        """Test deleting a product"""
        # First create a test product
        product_data = {
            "name": f"Product to Delete {uuid.uuid4()}",
            "cost_price": 100.0,
            "selling_price": 150.0,
            "stock_quantity": 50
        }
        
        response = requests.post(f"{API_URL}/products", json=product_data)
        self.assertEqual(response.status_code, 200)
        product_to_delete = response.json()
        
        # Delete the product
        response = requests.delete(f"{API_URL}/products/{product_to_delete['id']}")
        self.assertEqual(response.status_code, 200)
        
        # Verify it's deleted
        response = requests.get(f"{API_URL}/products/{product_to_delete['id']}")
        self.assertEqual(response.status_code, 404)
        
        # Test with non-existent ID
        response = requests.delete(f"{API_URL}/products/{uuid.uuid4()}")
        self.assertEqual(response.status_code, 404)
        
        print("✅ Delete product working")
    
    def test_07_create_sale(self):
        """Test creating a sale"""
        # First create some test products
        product1_data = {
            "name": f"Sale Product 1 {uuid.uuid4()}",
            "cost_price": 100.0,
            "selling_price": 150.0,
            "stock_quantity": 50
        }
        
        product2_data = {
            "name": f"Sale Product 2 {uuid.uuid4()}",
            "cost_price": 200.0,
            "selling_price": 300.0,
            "stock_quantity": 30
        }
        
        response = requests.post(f"{API_URL}/products", json=product1_data)
        self.assertEqual(response.status_code, 200)
        product1 = response.json()
        
        response = requests.post(f"{API_URL}/products", json=product2_data)
        self.assertEqual(response.status_code, 200)
        product2 = response.json()
        
        # Create a sale with multiple items
        sale_data = {
            "items": [
                {"product_id": product1["id"], "quantity": 5},
                {"product_id": product2["id"], "quantity": 3}
            ],
            "payment_method": "cash",
            "customer_name": "Test Customer",
            "is_credit": False
        }
        
        response = requests.post(f"{API_URL}/sales", json=sale_data)
        self.assertEqual(response.status_code, 200)
        
        created_sale = response.json()
        self.test_sales.append(created_sale)
        
        # Verify sale data
        self.assertEqual(len(created_sale["items"]), 2)
        self.assertEqual(created_sale["payment_method"], "cash")
        self.assertEqual(created_sale["customer_name"], "Test Customer")
        self.assertEqual(created_sale["is_credit"], False)
        
        # Verify calculations
        # Item 1: 5 * (150 - 100) = 250 profit
        # Item 2: 3 * (300 - 200) = 300 profit
        # Total profit: 550
        # Total amount: 5*150 + 3*300 = 750 + 900 = 1650
        
        self.assertEqual(created_sale["items"][0]["quantity"], 5)
        self.assertEqual(created_sale["items"][0]["unit_cost"], 100.0)
        self.assertEqual(created_sale["items"][0]["unit_price"], 150.0)
        self.assertEqual(created_sale["items"][0]["total_cost"], 500.0)
        self.assertEqual(created_sale["items"][0]["total_amount"], 750.0)
        self.assertEqual(created_sale["items"][0]["profit"], 250.0)
        
        self.assertEqual(created_sale["items"][1]["quantity"], 3)
        self.assertEqual(created_sale["items"][1]["unit_cost"], 200.0)
        self.assertEqual(created_sale["items"][1]["unit_price"], 300.0)
        self.assertEqual(created_sale["items"][1]["total_cost"], 600.0)
        self.assertEqual(created_sale["items"][1]["total_amount"], 900.0)
        self.assertEqual(created_sale["items"][1]["profit"], 300.0)
        
        self.assertEqual(created_sale["total_amount"], 1650.0)
        self.assertEqual(created_sale["total_cost"], 1100.0)
        self.assertEqual(created_sale["total_profit"], 550.0)
        
        # Verify stock was updated
        response = requests.get(f"{API_URL}/products/{product1['id']}")
        self.assertEqual(response.status_code, 200)
        updated_product1 = response.json()
        self.assertEqual(updated_product1["stock_quantity"], product1["stock_quantity"] - 5)
        
        response = requests.get(f"{API_URL}/products/{product2['id']}")
        self.assertEqual(response.status_code, 200)
        updated_product2 = response.json()
        self.assertEqual(updated_product2["stock_quantity"], product2["stock_quantity"] - 3)
        
        print("✅ Sale creation and stock update working")
        
        # Test insufficient stock error
        insufficient_sale = {
            "items": [
                {"product_id": product1["id"], "quantity": 100}  # More than available
            ],
            "payment_method": "cash"
        }
        
        response = requests.post(f"{API_URL}/sales", json=insufficient_sale)
        self.assertEqual(response.status_code, 400)
        self.assertIn("Insufficient stock", response.json()["detail"])
        
        print("✅ Insufficient stock validation working")
        
        # Test non-existent product
        nonexistent_sale = {
            "items": [
                {"product_id": str(uuid.uuid4()), "quantity": 1}  # Non-existent product
            ],
            "payment_method": "cash"
        }
        
        response = requests.post(f"{API_URL}/sales", json=nonexistent_sale)
        self.assertEqual(response.status_code, 404)
        self.assertIn("not found", response.json()["detail"])
        
        print("✅ Non-existent product validation working")
        
        return created_sale
    
    def test_08_get_sales(self):
        """Test retrieving all sales"""
        # First create a test sale
        test_sale = self.test_07_create_sale()
        
        # Get all sales
        response = requests.get(f"{API_URL}/sales")
        self.assertEqual(response.status_code, 200)
        
        sales = response.json()
        self.assertIsInstance(sales, list)
        
        # Verify our test sale is in the list
        sale_ids = [s["id"] for s in sales]
        self.assertIn(test_sale["id"], sale_ids)
        
        print("✅ Get all sales working")
    
    def test_09_dashboard(self):
        """Test dashboard statistics"""
        # First create some test products and sales to ensure data exists
        self.test_07_create_sale()
        
        # Get dashboard stats
        response = requests.get(f"{API_URL}/dashboard")
        self.assertEqual(response.status_code, 200)
        
        dashboard = response.json()
        
        # Verify dashboard structure
        self.assertIn("today_sales", dashboard)
        self.assertIn("today_profit", dashboard)
        self.assertIn("today_transactions", dashboard)
        self.assertIn("low_stock_products", dashboard)
        self.assertIn("total_products", dashboard)
        self.assertIn("products_near_expiry", dashboard)
        
        # Create a product with low stock
        low_stock_product = {
            "name": f"Low Stock Product {uuid.uuid4()}",
            "cost_price": 100.0,
            "selling_price": 150.0,
            "stock_quantity": 3,  # Below threshold of 5
            "category": "Low Stock Test"
        }
        
        response = requests.post(f"{API_URL}/products", json=low_stock_product)
        self.assertEqual(response.status_code, 200)
        
        # Create a product with near expiry
        near_expiry_product = {
            "name": f"Near Expiry Product {uuid.uuid4()}",
            "cost_price": 100.0,
            "selling_price": 150.0,
            "stock_quantity": 20,
            "category": "Expiry Test",
            "expiry_date": (datetime.now() + timedelta(days=5)).strftime("%Y-%m-%d")  # Within 7 days
        }
        
        response = requests.post(f"{API_URL}/products", json=near_expiry_product)
        self.assertEqual(response.status_code, 200)
        
        # Get updated dashboard stats
        response = requests.get(f"{API_URL}/dashboard")
        self.assertEqual(response.status_code, 200)
        
        updated_dashboard = response.json()
        
        # Verify low stock products
        low_stock_names = [p["name"] for p in updated_dashboard["low_stock_products"]]
        self.assertIn(low_stock_product["name"], low_stock_names)
        
        # Verify near expiry products
        expiry_names = [p["name"] for p in updated_dashboard["products_near_expiry"]]
        self.assertIn(near_expiry_product["name"], expiry_names)
        
        print("✅ Dashboard statistics working")

if __name__ == "__main__":
    # Run tests individually and print results
    test_cases = [
        'test_01_health_check',
        'test_02_create_product',
        'test_03_get_products',
        'test_04_get_product_by_id',
        'test_05_update_product',
        'test_06_delete_product',
        'test_07_create_sale',
        'test_08_get_sales',
        'test_09_dashboard'
    ]
    
    test_instance = BiasharaAPITest()
    
    for test_name in test_cases:
        print(f"\n{'='*50}")
        print(f"Running {test_name}")
        print(f"{'='*50}")
        test_method = getattr(test_instance, test_name)
        try:
            test_method()
            print(f"✅ {test_name} PASSED")
        except Exception as e:
            print(f"❌ {test_name} FAILED: {str(e)}")
    
    print("\n✅ All tests completed")