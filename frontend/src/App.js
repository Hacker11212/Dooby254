import React, { useState, useEffect } from "react";
import "./App.css";
import apiService from './services/apiService';
import OfflineIndicator from './components/OfflineIndicator';

// Admin Panel Component for Pay-as-You-Go Management
const AdminPanel = ({ onNavigate }) => {
  const [customers, setCustomers] = useState([]);
  const [payments, setPayments] = useState([]);
  const [lockStats, setLockStats] = useState({});
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('customers');

  useEffect(() => {
    fetchAdminData();
  }, []);

  const fetchAdminData = async () => {
    try {
      const [customersData, paymentsData] = await Promise.all([
        apiService.apiCall('get', '/customers'),
        apiService.apiCall('get', '/payments')  // This would need to be updated for all payments
      ]);
      
      setCustomers(customersData);
      setPayments(paymentsData);
      
      // Calculate lock stats
      const stats = {
        active: customersData.filter(c => c.status === 'ACTIVE').length,
        locked: customersData.filter(c => c.status === 'LOCKED').length,
        gracePeriod: customersData.filter(c => c.status === 'GRACE_PERIOD').length
      };
      setLockStats(stats);
      
    } catch (error) {
      console.error("Error fetching admin data:", error);
    } finally {
      setLoading(false);
    }
  };

  const runDailyChecks = async () => {
    try {
      setLoading(true);
      const result = await apiService.apiCall('post', '/run-daily-checks');
      alert(`Daily checks completed:\n- Checked ${result.checks_completed} customers\n- Locked ${result.devices_locked} devices\n- Unlocked ${result.devices_unlocked} devices`);
      fetchAdminData();
    } catch (error) {
      alert('Error running daily checks: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const lockDevice = async (customerId, reason) => {
    try {
      await apiService.apiCall('post', `/device-lock/${customerId}`, null, false);
      alert(`Device locked for customer ${customerId}`);
      fetchAdminData();
    } catch (error) {
      alert('Error locking device: ' + error.message);
    }
  };

  const unlockDevice = async (customerId) => {
    try {
      await apiService.apiCall('post', `/device-unlock/${customerId}`, null, false);
      alert(`Device unlocked for customer ${customerId}`);
      fetchAdminData();
    } catch (error) {
      alert('Error unlocking device: ' + error.message);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600 mx-auto mb-4"></div>
          <p>Loading admin panel...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-red-600 text-white p-4 flex justify-between items-center">
        <button onClick={() => onNavigate('dashboard')} className="text-2xl">←</button>
        <h1 className="text-xl font-bold">Pay-as-You-Go Admin</h1>
        <button onClick={runDailyChecks} className="bg-red-700 px-3 py-1 rounded text-sm">
          Run Checks
        </button>
      </div>

      {/* Stats Cards */}
      <div className="p-4">
        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="bg-white p-4 rounded-lg shadow text-center">
            <p className="text-gray-600 text-sm">Active Devices</p>
            <p className="text-2xl font-bold text-green-600">{lockStats.active || 0}</p>
          </div>
          <div className="bg-white p-4 rounded-lg shadow text-center">
            <p className="text-gray-600 text-sm">Locked Devices</p>
            <p className="text-2xl font-bold text-red-600">{lockStats.locked || 0}</p>
          </div>
          <div className="bg-white p-4 rounded-lg shadow text-center">
            <p className="text-gray-600 text-sm">Grace Period</p>
            <p className="text-2xl font-bold text-yellow-600">{lockStats.gracePeriod || 0}</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex mb-4">
          <button
            onClick={() => setActiveTab('customers')}
            className={`flex-1 py-2 px-4 rounded-l-lg ${activeTab === 'customers' ? 'bg-red-600 text-white' : 'bg-gray-200'}`}
          >
            Customers
          </button>
          <button
            onClick={() => setActiveTab('payments')}
            className={`flex-1 py-2 px-4 rounded-r-lg ${activeTab === 'payments' ? 'bg-red-600 text-white' : 'bg-gray-200'}`}
          >
            Payments
          </button>
        </div>

        {/* Content */}
        {activeTab === 'customers' && (
          <div className="space-y-3">
            <h3 className="font-semibold">Customer Devices</h3>
            {customers.length === 0 ? (
              <div className="bg-white p-4 rounded-lg shadow text-center">
                <p className="text-gray-500">No customers registered yet</p>
              </div>
            ) : (
              customers.map(customer => (
                <div key={customer.id} className="bg-white p-4 rounded-lg shadow">
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <h4 className="font-semibold">{customer.name}</h4>
                      <p className="text-gray-600 text-sm">{customer.phone}</p>
                      <p className="text-xs text-gray-500">Serial: {customer.device_serial || 'N/A'}</p>
                      <div className="flex items-center gap-2 mt-2">
                        <span className={`px-2 py-1 rounded text-xs font-semibold ${
                          customer.status === 'ACTIVE' ? 'bg-green-100 text-green-800' :
                          customer.status === 'LOCKED' ? 'bg-red-100 text-red-800' :
                          customer.status === 'GRACE_PERIOD' ? 'bg-yellow-100 text-yellow-800' :
                          'bg-gray-100 text-gray-800'
                        }`}>
                          {customer.status}
                        </span>
                        <span className="text-xs text-gray-500">
                          Payments: KSh {customer.total_payments_made?.toFixed(2) || '0.00'}
                        </span>
                      </div>
                      {customer.lock_reason && (
                        <p className="text-xs text-red-600 mt-1">{customer.lock_reason}</p>
                      )}
                    </div>
                    <div className="flex flex-col gap-2">
                      {customer.status === 'ACTIVE' ? (
                        <button
                          onClick={() => lockDevice(customer.id, 'Manual admin lock')}
                          className="bg-red-500 text-white px-3 py-1 rounded text-xs"
                        >
                          Lock
                        </button>
                      ) : (
                        <button
                          onClick={() => unlockDevice(customer.id)}
                          className="bg-green-500 text-white px-3 py-1 rounded text-xs"
                        >
                          Unlock
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'payments' && (
          <div className="space-y-3">
            <h3 className="font-semibold">Recent Payments</h3>
            {payments.length === 0 ? (
              <div className="bg-white p-4 rounded-lg shadow text-center">
                <p className="text-gray-500">No payments recorded yet</p>
              </div>
            ) : (
              payments.slice(0, 10).map(payment => (
                <div key={payment.id} className="bg-white p-4 rounded-lg shadow">
                  <div className="flex justify-between items-center">
                    <div>
                      <p className="font-semibold">KSh {payment.amount?.toFixed(2)}</p>
                      <p className="text-sm text-gray-600">Customer: {payment.customer_id}</p>
                      <p className="text-xs text-gray-500">
                        {payment.created_at ? new Date(payment.created_at).toLocaleDateString() : 'Unknown date'}
                      </p>
                      {payment.mpesa_receipt && (
                        <p className="text-xs text-gray-500">Receipt: {payment.mpesa_receipt}</p>
                      )}
                    </div>
                    <span className={`px-2 py-1 rounded text-xs font-semibold ${
                      payment.status === 'COMPLETED' ? 'bg-green-100 text-green-800' :
                      payment.status === 'PENDING' ? 'bg-yellow-100 text-yellow-800' :
                      payment.status === 'FAILED' ? 'bg-red-100 text-red-800' :
                      'bg-gray-100 text-gray-800'
                    }`}>
                      {payment.status}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};

// Customer Registration Component
const CustomerRegistration = ({ onNavigate }) => {
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    device_serial: '',
    grace_period_days: 3
  });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    
    try {
      await apiService.apiCall('post', '/customers', formData);
      alert('Customer registered successfully!');
      setFormData({
        name: '',
        phone: '',
        email: '',
        device_serial: '',
        grace_period_days: 3
      });
    } catch (error) {
      alert('Error registering customer: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-indigo-600 text-white p-4 flex justify-between items-center">
        <button onClick={() => onNavigate('dashboard')} className="text-2xl">←</button>
        <h1 className="text-xl font-bold">Register Customer</h1>
        <span></span>
      </div>

      {/* Form */}
      <div className="p-4">
        <form onSubmit={handleSubmit} className="bg-white p-6 rounded-lg shadow">
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-semibold mb-2">Customer Name *</label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({...formData, name: e.target.value})}
                className="w-full p-3 border rounded-lg"
                required
              />
            </div>
            
            <div>
              <label className="block text-sm font-semibold mb-2">Phone Number *</label>
              <input
                type="tel"
                value={formData.phone}
                onChange={(e) => setFormData({...formData, phone: e.target.value})}
                placeholder="0700000000"
                className="w-full p-3 border rounded-lg"
                required
              />
            </div>
            
            <div>
              <label className="block text-sm font-semibold mb-2">Email (Optional)</label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({...formData, email: e.target.value})}
                className="w-full p-3 border rounded-lg"
              />
            </div>
            
            <div>
              <label className="block text-sm font-semibold mb-2">Device Serial Number *</label>
              <input
                type="text"
                value={formData.device_serial}
                onChange={(e) => setFormData({...formData, device_serial: e.target.value})}
                className="w-full p-3 border rounded-lg"
                required
              />
            </div>
            
            <div>
              <label className="block text-sm font-semibold mb-2">Grace Period (Days)</label>
              <select
                value={formData.grace_period_days}
                onChange={(e) => setFormData({...formData, grace_period_days: parseInt(e.target.value)})}
                className="w-full p-3 border rounded-lg"
              >
                <option value={3}>3 Days</option>
                <option value={5}>5 Days</option>
                <option value={7}>7 Days</option>
              </select>
            </div>
            
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-indigo-600 text-white p-3 rounded-lg font-semibold disabled:opacity-50"
            >
              {loading ? 'Registering...' : 'Register Customer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// Payment Recording Component
const PaymentRecording = ({ onNavigate }) => {
  const [customers, setCustomers] = useState([]);
  const [formData, setFormData] = useState({
    customer_id: '',
    amount: '',
    payment_method: 'mpesa',
    reference: '',
    mpesa_receipt: '',
    notes: ''
  });
  const [loading, setLoading] = useState(false);
  const [fetchingCustomers, setFetchingCustomers] = useState(true);

  useEffect(() => {
    fetchCustomers();
  }, []);

  const fetchCustomers = async () => {
    try {
      const customersData = await apiService.apiCall('get', '/customers');
      setCustomers(customersData);
    } catch (error) {
      console.error("Error fetching customers:", error);
    } finally {
      setFetchingCustomers(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    
    try {
      // Create payment record
      const paymentData = {
        ...formData,
        amount: parseFloat(formData.amount)
      };
      
      const payment = await apiService.apiCall('post', '/payments', paymentData);
      
      // Complete payment immediately for manual recording
      const completeData = formData.mpesa_receipt ? 
        { mpesa_receipt: formData.mpesa_receipt } : null;
        
      await apiService.apiCall('post', `/payments/${payment.id}/complete`, completeData, false);
      
      alert('Payment recorded and device unlocked successfully!');
      setFormData({
        customer_id: '',
        amount: '',
        payment_method: 'mpesa',
        reference: '',
        mpesa_receipt: '',
        notes: ''
      });
    } catch (error) {
      alert('Error recording payment: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-green-600 text-white p-4 flex justify-between items-center">
        <button onClick={() => onNavigate('dashboard')} className="text-2xl">←</button>
        <h1 className="text-xl font-bold">Record Payment</h1>
        <span></span>
      </div>

      {/* Form */}
      <div className="p-4">
        {fetchingCustomers ? (
          <div className="text-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-600 mx-auto"></div>
            <p className="mt-2">Loading customers...</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="bg-white p-6 rounded-lg shadow">
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold mb-2">Customer *</label>
                <select
                  value={formData.customer_id}
                  onChange={(e) => setFormData({...formData, customer_id: e.target.value})}
                  className="w-full p-3 border rounded-lg"
                  required
                >
                  <option value="">Select a customer</option>
                  {customers.map(customer => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name} - {customer.phone}
                    </option>
                  ))}
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-semibold mb-2">Payment Amount (KSh) *</label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.amount}
                  onChange={(e) => setFormData({...formData, amount: e.target.value})}
                  className="w-full p-3 border rounded-lg"
                  required
                />
              </div>
              
              <div>
                <label className="block text-sm font-semibold mb-2">Payment Method</label>
                <select
                  value={formData.payment_method}
                  onChange={(e) => setFormData({...formData, payment_method: e.target.value})}
                  className="w-full p-3 border rounded-lg"
                >
                  <option value="mpesa">M-Pesa</option>
                  <option value="cash">Cash</option>
                  <option value="bank">Bank Transfer</option>
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-semibold mb-2">M-Pesa Receipt Number</label>
                <input
                  type="text"
                  value={formData.mpesa_receipt}
                  onChange={(e) => setFormData({...formData, mpesa_receipt: e.target.value})}
                  placeholder="e.g. QHJ12345678"
                  className="w-full p-3 border rounded-lg"
                />
              </div>
              
              <div>
                <label className="block text-sm font-semibold mb-2">Reference/Notes</label>
                <textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({...formData, notes: e.target.value})}
                  className="w-full p-3 border rounded-lg"
                  rows="3"
                />
              </div>
              
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-green-600 text-white p-3 rounded-lg font-semibold disabled:opacity-50"
              >
                {loading ? 'Recording Payment...' : 'Record Payment & Unlock Device'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

// Dashboard Component (Enhanced with Pay-as-You-Go stats)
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
        <p className="text-center text-green-100 text-sm">Pay-as-You-Go Business Solution</p>
        {!apiService.isOnline() && (
          <div className="mt-2 text-center">
            <span className="bg-green-700 px-2 py-1 rounded text-xs">Offline Mode</span>
          </div>
        )}
      </div>

      {/* Stats Cards - Business Stats */}
      <div className="p-4">
        <h3 className="font-semibold mb-3">Business Performance</h3>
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
            <p className="text-gray-600 text-sm">Products</p>
            <p className="text-2xl font-bold text-orange-600">{stats?.total_products || 0}</p>
          </div>
        </div>

        {/* Pay-as-You-Go Stats */}
        <h3 className="font-semibold mb-3">Device Financing Status</h3>
        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="bg-white p-4 rounded-lg shadow">
            <p className="text-gray-600 text-sm">Active Devices</p>
            <p className="text-2xl font-bold text-green-600">{stats?.active_customers || 0}</p>
          </div>
          <div className="bg-white p-4 rounded-lg shadow">
            <p className="text-gray-600 text-sm">Locked Devices</p>
            <p className="text-2xl font-bold text-red-600">{stats?.locked_customers || 0}</p>
          </div>
          <div className="bg-white p-4 rounded-lg shadow">
            <p className="text-gray-600 text-sm">Grace Period</p>
            <p className="text-2xl font-bold text-yellow-600">{stats?.grace_period_customers || 0}</p>
          </div>
          <div className="bg-white p-4 rounded-lg shadow">
            <p className="text-gray-600 text-sm">Overdue Amount</p>
            <p className="text-2xl font-bold text-red-600">KSh {stats?.overdue_payments?.toFixed(2) || '0.00'}</p>
          </div>
        </div>

        {/* Alerts */}
        {stats?.locked_customers > 0 && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
            <h3 className="text-red-800 font-semibold mb-2">🔒 Device Lock Alert</h3>
            <p className="text-red-700 text-sm">
              {stats.locked_customers} device{stats.locked_customers > 1 ? 's are' : ' is'} currently locked due to payment issues.
            </p>
          </div>
        )}

        {stats?.grace_period_customers > 0 && (
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
            <h3 className="text-yellow-800 font-semibold mb-2">⏰ Grace Period Alert</h3>
            <p className="text-yellow-700 text-sm">
              {stats.grace_period_customers} customer{stats.grace_period_customers > 1 ? 's are' : ' is'} in grace period. Devices will lock soon without payment.
            </p>
          </div>
        )}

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

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-4 mb-4">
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

        {/* Pay-as-You-Go Management Buttons */}
        <h3 className="font-semibold mb-3">Pay-as-You-Go Management</h3>
        <div className="grid grid-cols-2 gap-4">
          <button
            onClick={() => onNavigate('register-customer')}
            className="bg-indigo-600 text-white p-4 rounded-lg font-semibold text-lg shadow-lg active:bg-indigo-700"
          >
            👤 Register Customer
          </button>
          <button
            onClick={() => onNavigate('record-payment')}
            className="bg-green-600 text-white p-4 rounded-lg font-semibold text-lg shadow-lg active:bg-green-700"
          >
            💰 Record Payment
          </button>
          <button
            onClick={() => onNavigate('admin-panel')}
            className="bg-red-600 text-white p-4 rounded-lg font-semibold text-lg shadow-lg active:bg-red-700"
          >
            🔧 Admin Panel
          </button>
          <button
            onClick={() => onNavigate('payment-plans')}
            className="bg-pink-600 text-white p-4 rounded-lg font-semibold text-lg shadow-lg active:bg-pink-700"
          >
            📋 Payment Plans
          </button>
        </div>
      </div>
    </div>
  );
};

// Keep existing components (Products, NewSale, SalesHistory) unchanged...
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
      case 'register-customer':
        return <CustomerRegistration onNavigate={setCurrentView} />;
      case 'record-payment':
        return <PaymentRecording onNavigate={setCurrentView} />;
      case 'admin-panel':
        return <AdminPanel onNavigate={setCurrentView} />;
      case 'payment-plans':
        return <Dashboard onNavigate={setCurrentView} />; // Placeholder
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