// API Service with Offline-First Capability
import axios from 'axios';
import OfflineManager from './offlineManager';

class ApiService {
  constructor() {
    this.baseURL = process.env.REACT_APP_BACKEND_URL;
    this.apiURL = `${this.baseURL}/api`;
    this.offlineManager = new OfflineManager();
    
    // Setup axios interceptors for better error handling
    axios.interceptors.response.use(
      response => response,
      error => {
        if (!navigator.onLine) {
          console.log('Request failed - device is offline');
        }
        return Promise.reject(error);
      }
    );
  }

  // Generic API call with offline fallback
  async apiCall(method, endpoint, data = null, useOfflineFallback = true) {
    try {
      let response;
      
      switch (method.toLowerCase()) {
        case 'get':
          response = await axios.get(`${this.apiURL}${endpoint}`);
          break;
        case 'post':
          response = await axios.post(`${this.apiURL}${endpoint}`, data);
          break;
        case 'put':
          response = await axios.put(`${this.apiURL}${endpoint}`, data);
          break;
        case 'delete':
          response = await axios.delete(`${this.apiURL}${endpoint}`);
          break;
        default:
          throw new Error('Unsupported HTTP method');
      }
      
      return response.data;
    } catch (error) {
      console.error(`API call failed: ${method} ${endpoint}`, error);
      
      // If offline and we have offline fallback enabled
      if (!navigator.onLine && useOfflineFallback) {
        console.log('Using offline fallback for:', endpoint);
        return await this.handleOfflineFallback(method, endpoint, data);
      }
      
      throw error;
    }
  }

  // Handle offline fallback based on endpoint
  async handleOfflineFallback(method, endpoint, data) {
    switch (endpoint) {
      case '/products':
        if (method === 'get') {
          return await this.offlineManager.getProducts();
        } else if (method === 'post') {
          return await this.offlineManager.saveProduct({
            ...data,
            id: `offline_${Date.now()}_${Math.random()}`
          });
        }
        break;
        
      case '/sales':
        if (method === 'get') {
          return await this.offlineManager.getSales();
        } else if (method === 'post') {
          // Process sale offline
          return await this.processOfflineSale(data);
        }
        break;
        
      case '/dashboard':
        if (method === 'get') {
          return await this.offlineManager.getDashboardStats();
        }
        break;
        
      default:
        throw new Error('No offline fallback available for this endpoint');
    }
  }

  // Process sale when offline
  async processOfflineSale(saleData) {
    try {
      const products = await this.offlineManager.getProducts();
      const saleItems = [];
      let totalAmount = 0;
      let totalCost = 0;
      let totalProfit = 0;
      
      // Calculate sale details
      for (const item of saleData.items) {
        const product = products.find(p => p.id === item.product_id);
        if (!product) {
          throw new Error(`Product ${item.product_id} not found`);
        }
        
        if (product.stock_quantity < item.quantity) {
          throw new Error(`Insufficient stock for ${product.name}`);
        }
        
        const unitCost = product.cost_price;
        const unitPrice = product.selling_price;
        const quantity = item.quantity;
        const itemTotalCost = unitCost * quantity;
        const itemTotalAmount = unitPrice * quantity;
        const itemProfit = itemTotalAmount - itemTotalCost;
        
        const saleItem = {
          product_id: product.id,
          product_name: product.name,
          quantity: quantity,
          unit_cost: unitCost,
          unit_price: unitPrice,
          total_cost: itemTotalCost,
          total_amount: itemTotalAmount,
          profit: itemProfit
        };
        
        saleItems.push(saleItem);
        totalAmount += itemTotalAmount;
        totalCost += itemTotalCost;
        totalProfit += itemProfit;
      }
      
      // Create sale object
      const sale = {
        id: `offline_sale_${Date.now()}_${Math.random()}`,
        items: saleItems,
        total_amount: totalAmount,
        total_cost: totalCost,
        total_profit: totalProfit,
        payment_method: saleData.payment_method || 'cash',
        customer_name: saleData.customer_name,
        is_credit: saleData.is_credit || false,
        timestamp: new Date().toISOString()
      };
      
      // Save sale offline
      return await this.offlineManager.saveSale(sale);
    } catch (error) {
      console.error('Error processing offline sale:', error);
      throw error;
    }
  }

  // Products API methods
  async getProducts() {
    const products = await this.apiCall('get', '/products');
    
    // If online, sync with local storage
    if (navigator.onLine) {
      for (const product of products) {
        await this.offlineManager.addToStore('products', {
          ...product,
          syncStatus: 'synced',
          lastModified: new Date().toISOString()
        });
      }
    }
    
    return products;
  }

  async createProduct(productData) {
    const product = await this.apiCall('post', '/products', productData);
    
    // If online, mark as synced in local storage
    if (navigator.onLine) {
      await this.offlineManager.addToStore('products', {
        ...product,
        syncStatus: 'synced',
        lastModified: new Date().toISOString()
      });
    }
    
    return product;
  }

  async updateProduct(productId, updates) {
    const product = await this.apiCall('put', `/products/${productId}`, updates);
    
    // Update local storage
    if (navigator.onLine) {
      await this.offlineManager.addToStore('products', {
        ...product,
        syncStatus: 'synced',
        lastModified: new Date().toISOString()
      });
    }
    
    return product;
  }

  async deleteProduct(productId) {
    await this.apiCall('delete', `/products/${productId}`, null, false);
    
    // Remove from local storage
    await this.offlineManager.deleteFromStore('products', productId);
    
    return { message: 'Product deleted successfully' };
  }

  // Sales API methods
  async getSales() {
    const sales = await this.apiCall('get', '/sales');
    
    // If online, sync with local storage
    if (navigator.onLine) {
      for (const sale of sales) {
        await this.offlineManager.addToStore('sales', {
          ...sale,
          syncStatus: 'synced',
          lastModified: new Date().toISOString()
        });
      }
    }
    
    return sales;
  }

  async createSale(saleData) {
    return await this.apiCall('post', '/sales', saleData);
  }

  // Dashboard API methods
  async getDashboard() {
    return await this.apiCall('get', '/dashboard');
  }

  // Sync methods
  async syncOfflineData() {
    return await this.offlineManager.syncOfflineData();
  }

  async getSyncStatus() {
    return await this.offlineManager.getSyncStatus();
  }

  // Network status
  isOnline() {
    return navigator.onLine;
  }

  // Event listeners for network status
  onConnectionChange(callback) {
    window.addEventListener('connectionRestored', callback);
    window.addEventListener('connectionLost', callback);
    
    // Return cleanup function
    return () => {
      window.removeEventListener('connectionRestored', callback);
      window.removeEventListener('connectionLost', callback);
    };
  }

  onSyncStatusChange(callback) {
    window.addEventListener('syncStarted', callback);
    window.addEventListener('syncCompleted', callback);
    window.addEventListener('syncFailed', callback);
    
    // Return cleanup function
    return () => {
      window.removeEventListener('syncStarted', callback);
      window.removeEventListener('syncCompleted', callback);
      window.removeEventListener('syncFailed', callback);
    };
  }
}

export default new ApiService();