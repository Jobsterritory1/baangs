import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
  TextInput,
  Modal,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import api from '../../utils/api';
import { useAuth } from '../../contexts/AuthContext';
import { format } from 'date-fns';

interface Job {
  id: string;
  job_id: string;
  customer_name: string;
  phone_number: string;
  location: string;
  site_type: string;
  work_type: string;
  complaint: string;
  status: string;
  priority: string;
  scheduled_date: string;
  assigned_staff_id?: string;
}

export default function JobDetailScreen() {
  const { id } = useLocalSearchParams();
  const [job, setJob] = useState<Job | null>(null);
  const [loading, setLoading] = useState(true);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [visitNotes, setVisitNotes] = useState('');
  const [expense, setExpense] = useState('');
  const [newStatus, setNewStatus] = useState('');
  const { user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    fetchJob();
  }, [id]);

  const fetchJob = async () => {
    try {
      const response = await api.get(`/jobs/${id}`);
      setJob(response.data);
      setNewStatus(response.data.status);
    } catch (error) {
      console.error('Error fetching job:', error);
      Alert.alert('Error', 'Failed to load job details');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateStatus = async () => {
    if (!visitNotes.trim()) {
      Alert.alert('Error', 'Please enter visit notes');
      return;
    }

    try {
      await api.put(`/jobs/${id}`, {
        status: newStatus,
        visit_notes: visitNotes,
        expense: expense ? parseFloat(expense) : 0,
      });

      Alert.alert('Success', 'Job updated successfully');
      setShowUpdateModal(false);
      setVisitNotes('');
      setExpense('');
      fetchJob();
    } catch (error: any) {
      console.error('Error updating job:', error);
      Alert.alert('Error', error.response?.data?.detail || 'Failed to update job');
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending':
        return '#FF9500';
      case 'in_progress':
        return '#007AFF';
      case 'complete':
        return '#34C759';
      default:
        return '#8E8E93';
    }
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  if (!job) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.errorText}>Job not found</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.jobId}>{job.job_id}</Text>
            <View style={[styles.statusBadge, { backgroundColor: getStatusColor(job.status) }]}>
              <Text style={styles.statusText}>{job.status.replace('_', ' ')}</Text>
            </View>
          </View>

          <Text style={styles.customerName}>{job.customer_name}</Text>

          <View style={styles.detailRow}>
            <Ionicons name="call-outline" size={20} color="#8E8E93" />
            <Text style={styles.detailText}>{job.phone_number}</Text>
          </View>

          <View style={styles.detailRow}>
            <Ionicons name="location-outline" size={20} color="#8E8E93" />
            <Text style={styles.detailText}>{job.location}</Text>
          </View>

          <View style={styles.detailRow}>
            <Ionicons name="business-outline" size={20} color="#8E8E93" />
            <Text style={styles.detailText}>{job.site_type}</Text>
          </View>

          <View style={styles.detailRow}>
            <Ionicons name="construct-outline" size={20} color="#8E8E93" />
            <Text style={styles.detailText}>{job.work_type}</Text>
          </View>

          <View style={styles.detailRow}>
            <Ionicons name="calendar-outline" size={20} color="#8E8E93" />
            <Text style={styles.detailText}>
              {format(new Date(job.scheduled_date), 'MMMM dd, yyyy')}
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Ionicons name="flag-outline" size={20} color="#8E8E93" />
            <Text style={[styles.detailText, styles.priorityText]}>
              {job.priority.toUpperCase()} Priority
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Complaint</Text>
          <Text style={styles.complaintText}>{job.complaint}</Text>
        </View>
      </ScrollView>

      {user?.role === 'technician' && job.status !== 'complete' && (
        <TouchableOpacity
          style={styles.updateButton}
          onPress={() => setShowUpdateModal(true)}
        >
          <Text style={styles.updateButtonText}>Update Job Status</Text>
        </TouchableOpacity>
      )}

      <Modal
        visible={showUpdateModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowUpdateModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Update Job</Text>
              <TouchableOpacity onPress={() => setShowUpdateModal(false)}>
                <Ionicons name="close" size={28} color="#000" />
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>Status</Text>
            <View style={styles.statusOptions}>
              {['pending', 'in_progress', 'complete'].map((status) => (
                <TouchableOpacity
                  key={status}
                  style={[
                    styles.statusOption,
                    newStatus === status && styles.statusOptionActive,
                  ]}
                  onPress={() => setNewStatus(status)}
                >
                  <Text
                    style={[
                      styles.statusOptionText,
                      newStatus === status && styles.statusOptionTextActive,
                    ]}
                  >
                    {status.replace('_', ' ')}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Visit Notes *</Text>
            <TextInput
              style={styles.textArea}
              placeholder="Enter visit notes..."
              value={visitNotes}
              onChangeText={setVisitNotes}
              multiline
              numberOfLines={4}
            />

            <Text style={styles.label}>Expense (₹)</Text>
            <TextInput
              style={styles.input}
              placeholder="0"
              value={expense}
              onChangeText={setExpense}
              keyboardType="numeric"
            />

            <TouchableOpacity style={styles.submitButton} onPress={handleUpdateStatus}>
              <Text style={styles.submitButtonText}>Submit Update</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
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
    paddingBottom: 100,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  jobId: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  statusText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  customerName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#000',
    marginBottom: 16,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 12,
  },
  detailText: {
    fontSize: 16,
    color: '#3C3C43',
  },
  priorityText: {
    fontWeight: '600',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#000',
    marginBottom: 12,
  },
  complaintText: {
    fontSize: 16,
    color: '#3C3C43',
    lineHeight: 24,
  },
  updateButton: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#007AFF',
    padding: 16,
    alignItems: 'center',
  },
  updateButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  errorText: {
    fontSize: 18,
    color: '#8E8E93',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 24,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#000',
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
    marginBottom: 8,
  },
  statusOptions: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  statusOption: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
    alignItems: 'center',
  },
  statusOptionActive: {
    backgroundColor: '#007AFF',
    borderColor: '#007AFF',
  },
  statusOptionText: {
    fontSize: 14,
    color: '#000',
    textTransform: 'capitalize',
  },
  statusOptionTextActive: {
    color: '#fff',
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    marginBottom: 16,
    backgroundColor: '#f9f9f9',
  },
  textArea: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    marginBottom: 16,
    backgroundColor: '#f9f9f9',
    minHeight: 100,
    textAlignVertical: 'top',
  },
  submitButton: {
    backgroundColor: '#007AFF',
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
