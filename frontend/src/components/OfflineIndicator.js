// Offline Status Indicator Component
import React, { useState, useEffect } from 'react';
import apiService from '../services/apiService';

const OfflineIndicator = () => {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [syncStatus, setSyncStatus] = useState({
    isOnline: true,
    pendingOperations: 0,
    lastSyncTime: null
  });
  const [showSyncInfo, setShowSyncInfo] = useState(false);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    // Update sync status on mount
    updateSyncStatus();

    // Listen for connection changes
    const cleanupConnectionListener = apiService.onConnectionChange((event) => {
      const online = event.type === 'connectionRestored';
      setIsOnline(online);
      updateSyncStatus();
      
      if (online) {
        // Show sync notification when coming back online
        setShowSyncInfo(true);
        setTimeout(() => setShowSyncInfo(false), 3000);
      }
    });

    // Listen for sync events
    const cleanupSyncListener = apiService.onSyncStatusChange((event) => {
      const eventType = event.type;
      
      if (eventType === 'syncStarted') {
        setSyncing(true);
      } else if (eventType === 'syncCompleted') {
        setSyncing(false);
        updateSyncStatus();
        setShowSyncInfo(true);
        setTimeout(() => setShowSyncInfo(false), 2000);
      } else if (eventType === 'syncFailed') {
        setSyncing(false);
        updateSyncStatus();
      }
    });

    // Initial online status
    setIsOnline(navigator.onLine);

    // Cleanup listeners on unmount
    return () => {
      cleanupConnectionListener();
      cleanupSyncListener();
    };
  }, []);

  const updateSyncStatus = async () => {
    try {
      const status = await apiService.getSyncStatus();
      setSyncStatus(status);
    } catch (error) {
      console.error('Error updating sync status:', error);
    }
  };

  const handleManualSync = async () => {
    if (!isOnline) return;
    
    setSyncing(true);
    try {
      await apiService.syncOfflineData();
    } catch (error) {
      console.error('Manual sync failed:', error);
    } finally {
      setSyncing(false);
      updateSyncStatus();
    }
  };

  const formatLastSyncTime = (timestamp) => {
    if (!timestamp) return 'Never';
    
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / (1000 * 60));
    
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} minutes ago`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)} hours ago`;
    return date.toLocaleDateString();
  };

  // Don't show indicator if everything is normal (online and no pending ops)
  if (isOnline && syncStatus.pendingOperations === 0 && !syncing && !showSyncInfo) {
    return null;
  }

  return (
    <div className="fixed top-0 left-0 right-0 z-50">
      {/* Offline Status Bar */}
      {!isOnline && (
        <div className="bg-red-600 text-white px-4 py-2 text-sm flex items-center justify-between">
          <div className="flex items-center">
            <span className="mr-2">📴</span>
            <span>Offline Mode - Changes will sync when online</span>
          </div>
          {syncStatus.pendingOperations > 0 && (
            <span className="text-xs bg-red-700 px-2 py-1 rounded">
              {syncStatus.pendingOperations} pending
            </span>
          )}
        </div>
      )}

      {/* Sync Status Bar */}
      {isOnline && syncing && (
        <div className="bg-blue-600 text-white px-4 py-2 text-sm flex items-center">
          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
          <span>Syncing data...</span>
        </div>
      )}

      {/* Sync Success/Info Bar */}
      {isOnline && showSyncInfo && !syncing && (
        <div className="bg-green-600 text-white px-4 py-2 text-sm flex items-center">
          <span className="mr-2">✅</span>
          <span>
            {syncStatus.pendingOperations > 0 
              ? `${syncStatus.pendingOperations} items need syncing` 
              : 'All data synced'}
          </span>
        </div>
      )}

      {/* Pending Operations Indicator (when online but has pending ops) */}
      {isOnline && syncStatus.pendingOperations > 0 && !syncing && !showSyncInfo && (
        <div className="bg-yellow-600 text-white px-4 py-2 text-sm flex items-center justify-between">
          <div className="flex items-center">
            <span className="mr-2">⏳</span>
            <span>{syncStatus.pendingOperations} changes pending sync</span>
          </div>
          <button
            onClick={handleManualSync}
            className="text-xs bg-yellow-700 px-2 py-1 rounded hover:bg-yellow-800 transition-colors"
          >
            Sync Now
          </button>
        </div>
      )}
    </div>
  );
};

// Optional: Sync Status Modal/Panel for detailed info
export const SyncStatusPanel = ({ isOpen, onClose }) => {
  const [syncStatus, setSyncStatus] = useState({
    isOnline: true,
    pendingOperations: 0,
    lastSyncTime: null
  });

  useEffect(() => {
    if (isOpen) {
      updateSyncStatus();
    }
  }, [isOpen]);

  const updateSyncStatus = async () => {
    try {
      const status = await apiService.getSyncStatus();
      setSyncStatus(status);
    } catch (error) {
      console.error('Error getting sync status:', error);
    }
  };

  const formatLastSyncTime = (timestamp) => {
    if (!timestamp) return 'Never synced';
    return new Date(timestamp).toLocaleString();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-sm">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-semibold">Sync Status</h3>
          <button onClick={onClose} className="text-gray-500 text-xl">×</button>
        </div>
        
        <div className="space-y-3">
          <div className="flex justify-between">
            <span>Connection:</span>
            <span className={`font-semibold ${syncStatus.isOnline ? 'text-green-600' : 'text-red-600'}`}>
              {syncStatus.isOnline ? 'Online' : 'Offline'}
            </span>
          </div>
          
          <div className="flex justify-between">
            <span>Pending Changes:</span>
            <span className="font-semibold">{syncStatus.pendingOperations}</span>
          </div>
          
          <div className="flex justify-between">
            <span>Last Sync:</span>
            <span className="text-sm text-gray-600">
              {formatLastSyncTime(syncStatus.lastSyncTime)}
            </span>
          </div>
        </div>
        
        {syncStatus.isOnline && syncStatus.pendingOperations > 0 && (
          <button
            onClick={async () => {
              await apiService.syncOfflineData();
              updateSyncStatus();
            }}
            className="w-full mt-4 bg-blue-600 text-white py-2 rounded-lg font-semibold"
          >
            Sync Now
          </button>
        )}
      </div>
    </div>
  );
};

export default OfflineIndicator;