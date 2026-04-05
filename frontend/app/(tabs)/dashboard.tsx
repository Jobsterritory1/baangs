import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../contexts/AuthContext';
import api from '../../utils/api';

interface DashboardStats {
  total_jobs: number;
  pending_jobs: number;
  in_progress_jobs: number;
  completed_jobs: number;
  total_customers: number;
  total_staff: number;
  total_revenue: number;
  total_profit: number;
  total_expenses: number;
}

export default function DashboardScreen() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { user } = useAuth();

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      const response = await api.get('/dashboard/stats');
      setStats(response.data);
    } catch (error) {
      console.error('Error fetching stats:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchStats();
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  // Technician Dashboard
  if (user?.role === 'technician') {
    return (
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <Text style={styles.sectionTitle}>My Jobs Overview</Text>
        <View style={styles.statsGrid}>
          <View style={[styles.statCard, { backgroundColor: '#FF9500' }]}>
            <Ionicons name="time" size={32} color="#fff" />
            <Text style={styles.statValue}>{stats?.pending_jobs || 0}</Text>
            <Text style={styles.statLabel}>Pending</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: '#5856D6' }]}>
            <Ionicons name="hammer" size={32} color="#fff" />
            <Text style={styles.statValue}>{stats?.in_progress_jobs || 0}</Text>
            <Text style={styles.statLabel}>In Progress</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: '#34C759' }]}>
            <Ionicons name="checkmark-circle" size={32} color="#fff" />
            <Text style={styles.statValue}>{stats?.completed_jobs || 0}</Text>
            <Text style={styles.statLabel}>Completed</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: '#007AFF' }]}>
            <Ionicons name="briefcase" size={32} color="#fff" />
            <Text style={styles.statValue}>{stats?.total_jobs || 0}</Text>
            <Text style={styles.statLabel}>Total Jobs</Text>
          </View>
        </View>

        <View style={styles.infoCard}>
          <Ionicons name="information-circle" size={24} color="#007AFF" />
          <View style={styles.infoText}>
            <Text style={styles.infoTitle}>Today's Focus</Text>
            <Text style={styles.infoDescription}>
              {stats?.pending_jobs || 0} jobs pending · {stats?.in_progress_jobs || 0} in progress
            </Text>
          </View>
        </View>
      </ScrollView>
    );
  }

  // Admin Dashboard
  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      <Text style={styles.sectionTitle}>Job Overview</Text>
      <View style={styles.statsGrid}>
        <View style={[styles.statCard, { backgroundColor: '#007AFF' }]}>
          <Ionicons name="briefcase" size={32} color="#fff" />
          <Text style={styles.statValue}>{stats?.total_jobs || 0}</Text>
          <Text style={styles.statLabel}>Total Jobs</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: '#FF9500' }]}>
          <Ionicons name="time" size={32} color="#fff" />
          <Text style={styles.statValue}>{stats?.pending_jobs || 0}</Text>
          <Text style={styles.statLabel}>Pending</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: '#5856D6' }]}>
          <Ionicons name="hammer" size={32} color="#fff" />
          <Text style={styles.statValue}>{stats?.in_progress_jobs || 0}</Text>
          <Text style={styles.statLabel}>In Progress</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: '#34C759' }]}>
          <Ionicons name="checkmark-circle" size={32} color="#fff" />
          <Text style={styles.statValue}>{stats?.completed_jobs || 0}</Text>
          <Text style={styles.statLabel}>Completed</Text>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Financial Overview</Text>
      <View style={styles.financialCard}>
        <View style={styles.financialRow}>
          <View style={styles.financialItem}>
            <Ionicons name="cash" size={24} color="#34C759" />
            <View style={styles.financialText}>
              <Text style={styles.financialLabel}>Revenue</Text>
              <Text style={styles.financialValue}>
                ₹{stats?.total_revenue.toLocaleString() || 0}
              </Text>
            </View>
          </View>
        </View>
        <View style={styles.financialRow}>
          <View style={styles.financialItem}>
            <Ionicons name="trending-up" size={24} color="#007AFF" />
            <View style={styles.financialText}>
              <Text style={styles.financialLabel}>Profit</Text>
              <Text style={styles.financialValue}>
                ₹{stats?.total_profit.toLocaleString() || 0}
              </Text>
            </View>
          </View>
        </View>
        <View style={styles.financialRow}>
          <View style={styles.financialItem}>
            <Ionicons name="trending-down" size={24} color="#FF3B30" />
            <View style={styles.financialText}>
              <Text style={styles.financialLabel}>Expenses</Text>
              <Text style={styles.financialValue}>
                ₹{stats?.total_expenses.toLocaleString() || 0}
              </Text>
            </View>
          </View>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Resources</Text>
      <View style={styles.resourcesContainer}>
        <View style={styles.resourceCard}>
          <Ionicons name="people" size={48} color="#007AFF" />
          <Text style={styles.resourceValue}>{stats?.total_customers || 0}</Text>
          <Text style={styles.resourceLabel}>Customers</Text>
        </View>
        <View style={styles.resourceCard}>
          <Ionicons name="person" size={48} color="#FF9500" />
          <Text style={styles.resourceValue}>{stats?.total_staff || 0}</Text>
          <Text style={styles.resourceLabel}>Technicians</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F2F7',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    padding: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#000',
    marginTop: 8,
    marginBottom: 16,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 24,
  },
  statCard: {
    flex: 1,
    minWidth: '47%',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  statValue: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#fff',
    marginTop: 8,
  },
  statLabel: {
    fontSize: 14,
    color: '#fff',
    marginTop: 4,
  },
  financialCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  financialRow: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5EA',
  },
  financialItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  financialText: {
    flex: 1,
  },
  financialLabel: {
    fontSize: 14,
    color: '#8E8E93',
  },
  financialValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#000',
    marginTop: 4,
  },
  resourcesContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  resourceCard: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  resourceValue: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#000',
    marginTop: 12,
  },
  resourceLabel: {
    fontSize: 14,
    color: '#8E8E93',
    marginTop: 4,
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  infoText: {
    flex: 1,
  },
  infoTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
  },
  infoDescription: {
    fontSize: 14,
    color: '#8E8E93',
    marginTop: 4,
  },
});
