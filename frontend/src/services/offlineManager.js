// Offline Manager for Biashara360
// Handles offline data storage, sync, and conflict resolution

class OfflineManager {
  constructor() {
    this.dbName = 'Biashara360DB';
    this.version = 1;
    this.db = null;
    this.isOnline = navigator.onLine;
    this.syncQueue = [];
    
    this.init();
    this.setupEventListeners();
  }

  async init() {
    await this.openDB();
    await this.registerServiceWorker();
  }

  // Initialize IndexedDB
  async openDB() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.version);
      
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve(this.db);
      };
      
      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        
        // Products store
        if (!db.objectStoreNames.contains('products')) {
          const productsStore = db.createObjectStore('products', { keyPath: 'id' });
          productsStore.createIndex('name', 'name', { unique: false });
          productsStore.createIndex('category', 'category', { unique: false });
        }
        
        // Sales store
        if (!db.objectStoreNames.contains('sales')) {
          const salesStore = db.createObjectStore('sales', { keyPath: 'id' });
          salesStore.createIndex('timestamp', 'timestamp', { unique: false });
        }
        
        // Pending operations store (for sync queue)
        if (!db.objectStoreNames.contains('pendingOps')) {
          const pendingStore = db.createObjectStore('pendingOps', { keyPath: 'id' });
          pendingStore.createIndex('timestamp', 'timestamp', { unique: false });
          pendingStore.createIndex('type', 'type', { unique: false });
        }
        
        // App state store
        if (!db.objectStoreNames.contains('appState')) {
          db.createObjectStore('appState', { keyPath: 'key' });
        }
      };
    });
  }

  // Register service worker
  async registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      try {
        const registration = await navigator.serviceWorker.register('/sw.js');
        console.log('Service Worker registered:', registration);
        
        // Listen for messages from service worker
        navigator.serviceWorker.addEventListener('message', event => {
          if (event.data && event.data.type === 'BACKGROUND_SYNC_TRIGGERED') {
            this.syncOfflineData();
          }
        });
        
        return registration;
      } catch (error) {
        console.error('Service Worker registration failed:', error);
      }
    }
  }

  // Setup online/offline event listeners
  setupEventListeners() {
    window.addEventListener('online', () => {
      this.isOnline = true;
      console.log('Connection restored - starting sync');
      this.syncOfflineData();
      this.dispatchEvent('connectionRestored');
    });
    
    window.addEventListener('offline', () => {
      this.isOnline = false;
      console.log('Connection lost - switching to offline mode');
      this.dispatchEvent('connectionLost');
    });
  }

  // Custom event dispatcher
  dispatchEvent(eventName, data = null) {
    window.dispatchEvent(new CustomEvent(eventName, { detail: data }));
  }

  // Generic IndexedDB operations
  async getFromStore(storeName, key = null) {
    const transaction = this.db.transaction([storeName], 'readonly');
    const store = transaction.objectStore(storeName);
    
    if (key) {
      return new Promise((resolve, reject) => {
        const request = store.get(key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    } else {
      return new Promise((resolve, reject) => {
        const request = store.getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }
  }

  async addToStore(storeName, data) {
    const transaction = this.db.transaction([storeName], 'readwrite');
    const store = transaction.objectStore(storeName);
    
    return new Promise((resolve, reject) => {
      const request = store.put(data);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async deleteFromStore(storeName, key) {
    const transaction = this.db.transaction([storeName], 'readwrite');
    const store = transaction.objectStore(storeName);
    
    return new Promise((resolve, reject) => {
      const request = store.delete(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  // Products operations
  async getProducts() {
    try {
      return await this.getFromStore('products');
    } catch (error) {
      console.error('Error getting products from local storage:', error);
      return [];
    }
  }

  async saveProduct(product) {
    try {
      // Add timestamp for offline tracking
      product.lastModified = new Date().toISOString();
      product.syncStatus = this.isOnline ? 'synced' : 'pending';
      
      await this.addToStore('products', product);
      
      // If offline, add to sync queue
      if (!this.isOnline) {
        await this.addToPendingOps('product_create', product);
      }
      
      return product;
    } catch (error) {
      console.error('Error saving product locally:', error);
      throw error;
    }
  }

  async updateProduct(productId, updates) {
    try {
      const existingProduct = await this.getFromStore('products', productId);
      if (!existingProduct) {
        throw new Error('Product not found');
      }
      
      const updatedProduct = {
        ...existingProduct,
        ...updates,
        lastModified: new Date().toISOString(),
        syncStatus: this.isOnline ? 'synced' : 'pending'
      };
      
      await this.addToStore('products', updatedProduct);
      
      // If offline, add to sync queue
      if (!this.isOnline) {
        await this.addToPendingOps('product_update', { id: productId, ...updates });
      }
      
      return updatedProduct;
    } catch (error) {
      console.error('Error updating product locally:', error);
      throw error;
    }
  }

  // Sales operations
  async getSales() {
    try {
      return await this.getFromStore('sales');
    } catch (error) {
      console.error('Error getting sales from local storage:', error);
      return [];
    }
  }

  async saveSale(sale) {
    try {
      sale.lastModified = new Date().toISOString();
      sale.syncStatus = this.isOnline ? 'synced' : 'pending';
      
      await this.addToStore('sales', sale);
      
      // Update product stock locally
      for (const item of sale.items) {
        await this.updateProductStock(item.product_id, -item.quantity);
      }
      
      // If offline, add to sync queue
      if (!this.isOnline) {
        await this.addToPendingOps('sale_create', sale);
      }
      
      return sale;
    } catch (error) {
      console.error('Error saving sale locally:', error);
      throw error;
    }
  }

  async updateProductStock(productId, quantityChange) {
    try {
      const product = await this.getFromStore('products', productId);
      if (product) {
        product.stock_quantity += quantityChange;
        product.lastModified = new Date().toISOString();
        product.syncStatus = this.isOnline ? 'synced' : 'pending';
        await this.addToStore('products', product);
      }
    } catch (error) {
      console.error('Error updating product stock:', error);
    }
  }

  // Pending operations for sync queue
  async addToPendingOps(type, data) {
    const operation = {
      id: `${type}_${Date.now()}_${Math.random()}`,
      type,
      data,
      timestamp: new Date().toISOString(),
      retries: 0
    };
    
    await this.addToStore('pendingOps', operation);
  }

  async getPendingOps() {
    return await this.getFromStore('pendingOps');
  }

  async removePendingOp(id) {
    await this.deleteFromStore('pendingOps', id);
  }

  // Dashboard statistics (calculated locally)
  async getDashboardStats() {
    try {
      const products = await this.getProducts();
      const sales = await this.getSales();
      
      const today = new Date();
      const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      
      const todaySales = sales.filter(sale => 
        new Date(sale.timestamp) >= todayStart
      );
      
      const todayTotalSales = todaySales.reduce((sum, sale) => sum + sale.total_amount, 0);
      const todayTotalProfit = todaySales.reduce((sum, sale) => sum + sale.total_profit, 0);
      const todayTransactions = todaySales.length;
      
      const lowStockProducts = products.filter(p => p.stock_quantity < 5);
      
      // Products near expiry (within 7 days)
      const sevenDaysFromNow = new Date();
      sevenDaysFromNow.setDate(sevenDaysFromNow.getDate() + 7);
      
      const productsNearExpiry = products.filter(p => {
        if (!p.expiry_date) return false;
        const expiryDate = new Date(p.expiry_date);
        return expiryDate <= sevenDaysFromNow && expiryDate >= today;
      });
      
      return {
        today_sales: todayTotalSales,
        today_profit: todayTotalProfit,
        today_transactions: todayTransactions,
        low_stock_products: lowStockProducts,
        total_products: products.length,
        products_near_expiry: productsNearExpiry
      };
    } catch (error) {
      console.error('Error calculating dashboard stats:', error);
      return {
        today_sales: 0,
        today_profit: 0,
        today_transactions: 0,
        low_stock_products: [],
        total_products: 0,
        products_near_expiry: []
      };
    }
  }

  // Sync offline data when connection is restored
  async syncOfflineData() {
    if (!this.isOnline) {
      console.log('Cannot sync - still offline');
      return;
    }

    console.log('Starting offline data sync...');
    this.dispatchEvent('syncStarted');
    
    try {
      const pendingOps = await this.getPendingOps();
      let successCount = 0;
      let errorCount = 0;
      
      for (const operation of pendingOps) {
        try {
          await this.processPendingOperation(operation);
          await this.removePendingOp(operation.id);
          successCount++;
        } catch (error) {
          console.error('Failed to sync operation:', operation, error);
          errorCount++;
        }
      }
      
      console.log(`Sync completed: ${successCount} successful, ${errorCount} failed`);
      this.dispatchEvent('syncCompleted', { successCount, errorCount });
      
    } catch (error) {
      console.error('Sync failed:', error);
      this.dispatchEvent('syncFailed', { error });
    }
  }

  async processPendingOperation(operation) {
    const { type, data } = operation;
    
    // This would make actual API calls to sync with backend
    switch (type) {
      case 'product_create':
        // Make API call to create product on server
        console.log('Syncing product creation:', data.name);
        break;
        
      case 'product_update':
        // Make API call to update product on server
        console.log('Syncing product update:', data.id);
        break;
        
      case 'sale_create':
        // Make API call to create sale on server
        console.log('Syncing sale creation:', data.id);
        break;
        
      default:
        console.warn('Unknown operation type:', type);
    }
  }

  // Check if app is currently online
  isAppOnline() {
    return this.isOnline;
  }

  // Get sync status
  async getSyncStatus() {
    const pendingOps = await this.getPendingOps();
    return {
      isOnline: this.isOnline,
      pendingOperations: pendingOps.length,
      lastSyncTime: await this.getLastSyncTime()
    };
  }

  async getLastSyncTime() {
    try {
      const state = await this.getFromStore('appState', 'lastSyncTime');
      return state ? state.value : null;
    } catch (error) {
      return null;
    }
  }

  async setLastSyncTime(timestamp) {
    await this.addToStore('appState', {
      key: 'lastSyncTime',
      value: timestamp
    });
  }
}

export default OfflineManager;