import React, { useState, useEffect } from "react";
import "./App.css";
import apiService from './services/apiService';
import OfflineIndicator from './components/OfflineIndicator';

// Dashboard Component
const Dashboard = ({ onNavigate }) => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchDashboard();
  }, []);

  const fetchDashboard = async () => {
    try {
      setError(null);
      const response = await apiService.getDashboard();
      setStats(response);
    } catch (error) {
      console.error("Error fetching dashboard:", error);
      setError("Failed to load dashboard data");
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600 mx-auto mb-4"></div>
          <p>Loading dashboard...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600 mb-4">{error}</p>
          <button
            onClick={fetchDashboard}
            className="bg-green-600 text-white px-4 py-2 rounded-lg"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-green-600 text-white p-4">
        <h1 className="text-2xl font-bold text-center">Biashara360</h1>
        <p className="text-center text-green-100 text-sm">Your Business Companion</p>
        {!apiService.isOnline() && (
          <div className="mt-2 text-center">
            <span className="bg-green-700 px-2 py-1 rounded text-xs">Offline Mode</span>
          </div>
        )}
      </div>

      {/* Stats Cards */}
      <div className="p-4">
        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="bg-white p-4 rounded-lg shadow">
            <p className="text-gray-600 text-sm">Today's Sales</p>
            <p className="text-2xl font-bold text-green-600">KSh {stats?.today_sales?.toFixed(2) || '0.00'}</p>
          </div>
          <div className="bg-white p-4 rounded-lg shadow">
            <p className="text-gray-600 text-sm">Today's Profit</p>
            <p className="text-2xl font-bold text-blue-600">KSh {stats?.today_profit?.toFixed(2) || '0.00'}</p>
          </div>
          <div className="bg-white p-4 rounded-lg shadow">
            <p className="text-gray-600 text-sm">Transactions</p>
            <p className="text-2xl font-bold text-purple-600">{stats?.today_transactions || 0}</p>
          </div>
          <div className="bg-white p-4 rounded-lg shadow">
            <p className="text-gray-600 text-sm">Total Products</p>
            <p className="text-2xl font-bold text-orange-600">{stats?.total_products || 0}</p>
          </div>
        </div>

        {/* Alerts */}
        {stats?.low_stock_products?.length > 0 && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
            <h3 className="text-red-800 font-semibold mb-2">⚠️ Low Stock Alert</h3>
            <div className="space-y-1">
              {stats.low_stock_products.slice(0, 3).map(product => (
                <p key={product.id} className="text-red-700 text-sm">
                  {product.name}: {product.stock_quantity} left
                </p>
              ))}
            </div>
          </div>
        )}

        {stats?.products_near_expiry?.length > 0 && (
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
            <h3 className="text-yellow-800 font-semibold mb-2">📅 Expiry Alert</h3>
            <div className="space-y-1">
              {stats.products_near_expiry.slice(0, 3).map(product => (
                <p key={product.id} className="text-yellow-700 text-sm">
                  {product.name}: Expires {product.expiry_date}
                </p>
              ))}
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-4">
          <button
            onClick={() => onNavigate('sale')}
            className="bg-green-600 text-white p-4 rounded-lg font-semibold text-lg shadow-lg active:bg-green-700"
          >
            🛒 New Sale
          </button>
          <button
            onClick={() => onNavigate('products')}
            className="bg-blue-600 text-white p-4 rounded-lg font-semibold text-lg shadow-lg active:bg-blue-700"
          >
            📦 Products
          </button>
          <button
            onClick={() => onNavigate('sales')}
            className="bg-purple-600 text-white p-4 rounded-lg font-semibold text-lg shadow-lg active:bg-purple-700"
          >
            📊 Sales History
          </button>
          <button
            onClick={() => onNavigate('reports')}
            className="bg-orange-600 text-white p-4 rounded-lg font-semibold text-lg shadow-lg active:bg-orange-700"
          >
            📈 Reports
          </button>
        </div>
      </div>
    </div>
  );
};

// Products Component
const Products = ({ onNavigate }) => {
  const [products, setProducts] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [formData, setFormData] = useState({
    name: '',
    cost_price: '',
    selling_price: '',
    stock_quantity: '',
    category: 'General',
    expiry_date: ''
  });

  useEffect(() => {
    fetchProducts();
  }, []);

  const fetchProducts = async () => {
    try {
      const response = await apiService.getProducts();
      setProducts(response);
    } catch (error) {
      console.error("Error fetching products:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const data = { ...formData };
      if (data.expiry_date === '') delete data.expiry_date;
      
      await apiService.createProduct({
        ...data,
        cost_price: parseFloat(data.cost_price),
        selling_price: parseFloat(data.selling_price),
        stock_quantity: parseInt(data.stock_quantity)
      });
      
      setFormData({
        name: '',
        cost_price: '',
        selling_price: '',
        stock_quantity: '',
        category: 'General',
        expiry_date: ''
      });
      setShowForm(false);
      fetchProducts();
      
      if (!apiService.isOnline()) {
        alert("Product added offline. It will sync when connection is restored.");
      }
    } catch (error) {
      console.error("Error creating product:", error);
      alert("Error creating product. Please try again.");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p>Loading products...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-blue-600 text-white p-4 flex justify-between items-center">
        <button onClick={() => onNavigate('dashboard')} className="text-2xl">←</button>
        <h1 className="text-xl font-bold">Products</h1>
        <button onClick={() => setShowForm(true)} className="text-2xl">+</button>
      </div>

      {/* Add Product Form */}
      {showForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md max-h-96 overflow-y-auto">
            <h2 className="text-xl font-bold mb-4">Add New Product</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <input
                type="text"
                placeholder="Product name"
                value={formData.name}
                onChange={(e) => setFormData({...formData, name: e.target.value})}
                className="w-full p-3 border rounded-lg"
                required
              />
              <input
                type="number"
                step="0.01"
                placeholder="Cost price (KSh)"
                value={formData.cost_price}
                onChange={(e) => setFormData({...formData, cost_price: e.target.value})}
                className="w-full p-3 border rounded-lg"
                required
              />
              <input
                type="number"
                step="0.01"
                placeholder="Selling price (KSh)"
                value={formData.selling_price}
                onChange={(e) => setFormData({...formData, selling_price: e.target.value})}
                className="w-full p-3 border rounded-lg"
                required
              />
              <input
                type="number"
                placeholder="Stock quantity"
                value={formData.stock_quantity}
                onChange={(e) => setFormData({...formData, stock_quantity: e.target.value})}
                className="w-full p-3 border rounded-lg"
                required
              />
              <input
                type="date"
                placeholder="Expiry date (optional)"
                value={formData.expiry_date}
                onChange={(e) => setFormData({...formData, expiry_date: e.target.value})}
                className="w-full p-3 border rounded-lg"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 bg-blue-600 text-white p-3 rounded-lg font-semibold"
                >
                  Add Product
                </button>
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="flex-1 bg-gray-500 text-white p-3 rounded-lg font-semibold"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Products List */}
      <div className="p-4">
        {products.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-gray-500 mb-4">No products yet</p>
            <button
              onClick={() => setShowForm(true)}
              className="bg-blue-600 text-white px-6 py-3 rounded-lg font-semibold"
            >
              Add Your First Product
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {products.map(product => (
              <div key={product.id} className="bg-white p-4 rounded-lg shadow">
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-lg">{product.name}</h3>
                      {product.syncStatus === 'pending' && (
                        <span className="text-xs bg-yellow-100 text-yellow-800 px-2 py-1 rounded">
                          Pending Sync
                        </span>
                      )}
                    </div>
                    <p className="text-gray-600 text-sm">{product.category}</p>
                    <div className="flex justify-between mt-2">
                      <span className="text-sm">Cost: KSh {product.cost_price}</span>
                      <span className="text-sm">Price: KSh {product.selling_price}</span>
                    </div>
                    <div className="flex justify-between mt-1">
                      <span className={`text-sm ${product.stock_quantity < 5 ? 'text-red-600' : 'text-green-600'}`}>
                        Stock: {product.stock_quantity}
                      </span>
                      <span className="text-sm text-blue-600">
                        Profit: KSh {(product.selling_price - product.cost_price).toFixed(2)}
                      </span>
                    </div>
                    {product.expiry_date && (
                      <p className="text-xs text-yellow-600 mt-1">Expires: {product.expiry_date}</p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// New Sale Component
const NewSale = ({ onNavigate }) => {
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    fetchProducts();
  }, []);

  const fetchProducts = async () => {
    try {
      const response = await apiService.getProducts();
      setProducts(response.filter(p => p.stock_quantity > 0));
    } catch (error) {
      console.error("Error fetching products:", error);
    } finally {
      setLoading(false);
    }
  };

  const addToCart = (product) => {
    const existingItem = cart.find(item => item.product_id === product.id);
    if (existingItem) {
      if (existingItem.quantity < product.stock_quantity) {
        setCart(cart.map(item =>
          item.product_id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        ));
      }
    } else {
      setCart([...cart, {
        product_id: product.id,
        product_name: product.name,
        quantity: 1,
        unit_price: product.selling_price,
        unit_cost: product.cost_price
      }]);
    }
  };

  const updateQuantity = (productId, quantity) => {
    if (quantity === 0) {
      setCart(cart.filter(item => item.product_id !== productId));
    } else {
      setCart(cart.map(item =>
        item.product_id === productId
          ? { ...item, quantity }
          : item
      ));
    }
  };

  const calculateTotal = () => {
    return cart.reduce((sum, item) => sum + (item.unit_price * item.quantity), 0);
  };

  const calculateProfit = () => {
    return cart.reduce((sum, item) => sum + ((item.unit_price - item.unit_cost) * item.quantity), 0);
  };

  const completeSale = async () => {
    if (cart.length === 0) return;
    
    setProcessing(true);
    try {
      const saleData = {
        items: cart.map(item => ({
          product_id: item.product_id,
          quantity: item.quantity
        })),
        payment_method: 'cash'
      };
      
      await apiService.createSale(saleData);
      
      // Reset cart and redirect
      setCart([]);
      const message = `Sale completed! Total: KSh ${calculateTotal().toFixed(2)}, Profit: KSh ${calculateProfit().toFixed(2)}`;
      
      if (!apiService.isOnline()) {
        alert(message + "\n\nSale recorded offline. It will sync when connection is restored.");
      } else {
        alert(message);
      }
      
      onNavigate('dashboard');
    } catch (error) {
      console.error("Error completing sale:", error);
      alert("Error completing sale. Please try again.");
    } finally {
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600 mx-auto mb-4"></div>
          <p>Loading products...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-green-600 text-white p-4 flex justify-between items-center">
        <button onClick={() => onNavigate('dashboard')} className="text-2xl">←</button>
        <h1 className="text-xl font-bold">New Sale</h1>
        <span className="text-lg">KSh {calculateTotal().toFixed(2)}</span>
      </div>

      {/* Cart Summary */}
      {cart.length > 0 && (
        <div className="bg-white border-b p-4">
          <div className="flex justify-between items-center">
            <div>
              <p className="font-semibold">Total: KSh {calculateTotal().toFixed(2)}</p>
              <p className="text-green-600 text-sm">Profit: KSh {calculateProfit().toFixed(2)}</p>
            </div>
            <button
              onClick={completeSale}
              disabled={processing}
              className="bg-green-600 text-white px-6 py-2 rounded-lg font-semibold disabled:opacity-50"
            >
              {processing ? 'Processing...' : 'Complete Sale'}
            </button>
          </div>
        </div>
      )}

      {/* Cart Items */}
      {cart.length > 0 && (
        <div className="bg-gray-100 p-4">
          <h3 className="font-semibold mb-2">Cart Items:</h3>
          <div className="space-y-2">
            {cart.map(item => (
              <div key={item.product_id} className="bg-white p-3 rounded flex justify-between">
                <span>{item.product_name}</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => updateQuantity(item.product_id, item.quantity - 1)}
                    className="bg-red-500 text-white w-6 h-6 rounded text-sm"
                  >
                    -
                  </button>
                  <span>{item.quantity}</span>
                  <button
                    onClick={() => updateQuantity(item.product_id, item.quantity + 1)}
                    className="bg-green-500 text-white w-6 h-6 rounded text-sm"
                  >
                    +
                  </button>
                  <span className="ml-2">KSh {(item.unit_price * item.quantity).toFixed(2)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Products */}
      <div className="p-4">
        {products.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-gray-500 mb-4">No products available for sale</p>
            <button
              onClick={() => onNavigate('products')}
              className="bg-blue-600 text-white px-6 py-3 rounded-lg font-semibold"
            >
              Add Products
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {products.map(product => (
              <div key={product.id} className="bg-white p-4 rounded-lg shadow">
                <div className="flex justify-between items-center">
                  <div>
                    <h3 className="font-semibold">{product.name}</h3>
                    <p className="text-gray-600">KSh {product.selling_price}</p>
                    <p className="text-sm text-gray-500">Stock: {product.stock_quantity}</p>
                  </div>
                  <button
                    onClick={() => addToCart(product)}
                    className="bg-green-600 text-white px-4 py-2 rounded-lg font-semibold"
                  >
                    Add
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// Sales History Component
const SalesHistory = ({ onNavigate }) => {
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchSales();
  }, []);

  const fetchSales = async () => {
    try {
      const response = await apiService.getSales();
      setSales(response);
    } catch (error) {
      console.error("Error fetching sales:", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600 mx-auto mb-4"></div>
          <p>Loading sales...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-purple-600 text-white p-4 flex justify-between items-center">
        <button onClick={() => onNavigate('dashboard')} className="text-2xl">←</button>
        <h1 className="text-xl font-bold">Sales History</h1>
        <span></span>
      </div>

      {/* Sales List */}
      <div className="p-4">
        {sales.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-gray-500 mb-4">No sales yet</p>
            <button
              onClick={() => onNavigate('sale')}
              className="bg-green-600 text-white px-6 py-3 rounded-lg font-semibold"
            >
              Make Your First Sale
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {sales.map(sale => (
              <div key={sale.id} className="bg-white p-4 rounded-lg shadow">
                <div className="flex justify-between items-start mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-gray-500">
                      {new Date(sale.timestamp).toLocaleDateString()} {new Date(sale.timestamp).toLocaleTimeString()}
                    </span>
                    {sale.syncStatus === 'pending' && (
                      <span className="text-xs bg-yellow-100 text-yellow-800 px-2 py-1 rounded">
                        Pending Sync
                      </span>
                    )}
                  </div>
                  <span className="text-lg font-semibold text-green-600">
                    KSh {sale.total_amount.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-blue-600">Profit: KSh {sale.total_profit.toFixed(2)}</span>
                  <span className="text-gray-600">{sale.items.length} items</span>
                </div>
                <div className="mt-2 text-sm text-gray-600">
                  {sale.items.map((item, index) => (
                    <div key={`${sale.id}-${item.product_id || index}`}>
                      {item.product_name} x{item.quantity}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// Main App Component
function App() {
  const [currentView, setCurrentView] = useState('dashboard');

  const renderView = () => {
    switch (currentView) {
      case 'products':
        return <Products onNavigate={setCurrentView} />;
      case 'sale':
        return <NewSale onNavigate={setCurrentView} />;
      case 'sales':
        return <SalesHistory onNavigate={setCurrentView} />;
      case 'reports':
        return <Dashboard onNavigate={setCurrentView} />; // Placeholder
      default:
        return <Dashboard onNavigate={setCurrentView} />;
    }
  };

  return (
    <div className="App">
      <OfflineIndicator />
      {renderView()}
    </div>
  );
}

export default App;