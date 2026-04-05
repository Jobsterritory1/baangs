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
  Image,
  Switch,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import api from '../../utils/api';
import { useAuth } from '../../contexts/AuthContext';
import { format } from 'date-fns';
import { Picker } from '@react-native-picker/picker';

// Conditionally import BarCodeScanner - it may not be available in Expo Go
let BarCodeScanner: any = null;
let barcodeScannerAvailable = false;

try {
  const BarcodeModule = require('expo-barcode-scanner');
  BarCodeScanner = BarcodeModule.BarCodeScanner;
  barcodeScannerAvailable = true;
} catch (error) {
  console.log('Barcode scanner not available - this is normal in Expo Go');
  barcodeScannerAvailable = false;
}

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

interface JobUpdate {
  update_time: string;
  staff_name: string;
  status: string;
  visit_notes: string;
  expense: number;
  scanned_barcodes?: string[];
  item_photos?: string[];
  payment_collected?: boolean;
  payment_amount?: number;
  payment_method?: string;
  payment_reference?: string;
  payment_remarks?: string;
}

export default function JobDetailScreen() {
  const { id } = useLocalSearchParams();
  const [job, setJob] = useState<Job | null>(null);
  const [updates, setUpdates] = useState<JobUpdate[]>([]);
  const [loading, setLoading] = useState(true);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [hasPermission, setHasPermission] = useState(false);
  
  // Form fields
  const [visitNotes, setVisitNotes] = useState('');
  const [expense, setExpense] = useState('');
  const [newStatus, setNewStatus] = useState('');
  const [scannedBarcodes, setScannedBarcodes] = useState<string[]>([]);
  const [itemPhotos, setItemPhotos] = useState<string[]>([]);
  const [paymentCollected, setPaymentCollected] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentRemarks, setPaymentRemarks] = useState('');
  
  const { user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    fetchJob();
    fetchJobUpdates();
    if (barcodeScannerAvailable) {
      requestPermissions();
    }
  }, [id]);

  const requestPermissions = async () => {
    if (barcodeScannerAvailable && BarCodeScanner) {
      const { status } = await BarCodeScanner.requestPermissionsAsync();
      setHasPermission(status === 'granted');
    }
  };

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

  const fetchJobUpdates = async () => {
    try {
      const response = await api.get(`/jobs/${id}/updates`);
      setUpdates(response.data);
    } catch (error) {
      console.error('Error fetching updates:', error);
    }
  };

  const handleBarCodeScanned = ({ type, data }: { type: string; data: string }) => {
    setScannedBarcodes([...scannedBarcodes, data]);
    setShowScannerModal(false);
    Alert.alert('Barcode Scanned', `Type: ${type}\nData: ${data}`);
  };

  const openBarcodeScanner = () => {
    if (!barcodeScannerAvailable) {
      Alert.alert(
        'Barcode Scanner Unavailable',
        'Barcode scanning requires a development build. You can manually enter barcode values instead.',
        [
          { text: 'OK' },
          {
            text: 'Enter Manually',
            onPress: () => {
              Alert.prompt(
                'Enter Barcode',
                'Enter the barcode value:',
                (text) => {
                  if (text && text.trim()) {
                    setScannedBarcodes([...scannedBarcodes, text.trim()]);
                  }
                }
              );
            },
          },
        ]
      );
      return;
    }
    setShowScannerModal(true);
  };

  const takeItemPhoto = async () => {
    try {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.5,
        base64: true,
      });

      if (!result.canceled && result.assets[0].base64) {
        const photoBase64 = `data:image/jpeg;base64,${result.assets[0].base64}`;
        setItemPhotos([...itemPhotos, photoBase64]);
      }
    } catch (error) {
      console.error('Error taking photo:', error);
      Alert.alert('Error', 'Failed to take photo');
    }
  };

  const removeItemPhoto = (index: number) => {
    setItemPhotos(itemPhotos.filter((_, i) => i !== index));
  };

  const removeBarcode = (index: number) => {
    setScannedBarcodes(scannedBarcodes.filter((_, i) => i !== index));
  };

  const handleUpdateStatus = async () => {
    if (!visitNotes.trim()) {
      Alert.alert('Error', 'Please enter visit notes');
      return;
    }

    if (paymentCollected && !paymentAmount) {
      Alert.alert('Error', 'Please enter payment amount');
      return;
    }

    try {
      await api.put(`/jobs/${id}`, {
        status: newStatus,
        visit_notes: visitNotes,
        expense: expense ? parseFloat(expense) : 0,
        scanned_barcodes: scannedBarcodes,
        item_photos: itemPhotos,
        payment_collected: paymentCollected,
        payment_amount: paymentCollected ? parseFloat(paymentAmount) : 0,
        payment_method: paymentCollected ? paymentMethod : '',
        payment_reference: paymentCollected ? paymentReference : '',
        payment_remarks: paymentCollected ? paymentRemarks : '',
      });

      Alert.alert('Success', 'Job updated successfully');
      setShowUpdateModal(false);
      resetForm();
      fetchJob();
      fetchJobUpdates();
    } catch (error: any) {
      console.error('Error updating job:', error);
      Alert.alert('Error', error.response?.data?.detail || 'Failed to update job');
    }
  };

  const resetForm = () => {
    setVisitNotes('');
    setExpense('');
    setScannedBarcodes([]);
    setItemPhotos([]);
    setPaymentCollected(false);
    setPaymentAmount('');
    setPaymentMethod('Cash');
    setPaymentReference('');
    setPaymentRemarks('');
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
        {/* Job Details Card */}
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

        {/* Complaint Card */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Complaint</Text>
          <Text style={styles.complaintText}>{job.complaint}</Text>
        </View>

        {/* Job Updates History */}
        {updates.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Update History</Text>
            {updates.map((update, index) => (
              <View key={index} style={styles.updateItem}>
                <View style={styles.updateHeader}>
                  <Text style={styles.updateStaff}>{update.staff_name}</Text>
                  <Text style={styles.updateTime}>
                    {format(new Date(update.update_time), 'MMM dd, hh:mm a')}
                  </Text>
                </View>
                <Text style={styles.updateStatus}>Status: {update.status}</Text>
                {update.visit_notes && (
                  <Text style={styles.updateNotes}>{update.visit_notes}</Text>
                )}
                {update.expense > 0 && (
                  <Text style={styles.updateExpense}>Expense: ₹{update.expense}</Text>
                )}
                {update.scanned_barcodes && update.scanned_barcodes.length > 0 && (
                  <View style={styles.barcodeList}>
                    <Text style={styles.updateLabel}>Scanned Items:</Text>
                    {update.scanned_barcodes.map((barcode, idx) => (
                      <Text key={idx} style={styles.barcodeText}>• {barcode}</Text>
                    ))}
                  </View>
                )}
                {update.item_photos && update.item_photos.length > 0 && (
                  <View style={styles.photoGrid}>
                    {update.item_photos.map((photo, idx) => (
                      <Image key={idx} source={{ uri: photo }} style={styles.updatePhoto} />
                    ))}
                  </View>
                )}
                {update.payment_collected && (
                  <View style={styles.paymentInfo}>
                    <Text style={styles.paymentLabel}>Payment Collected:</Text>
                    <Text style={styles.paymentAmount}>₹{update.payment_amount}</Text>
                    <Text style={styles.paymentMethod}>via {update.payment_method}</Text>
                    {update.payment_reference && (
                      <Text style={styles.paymentRef}>Ref: {update.payment_reference}</Text>
                    )}
                  </View>
                )}
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {user?.role === 'technician' && job.status !== 'complete' && (
        <TouchableOpacity
          style={styles.updateButton}
          onPress={() => setShowUpdateModal(true)}
        >
          <Text style={styles.updateButtonText}>Update Job Status</Text>
        </TouchableOpacity>
      )}

      {/* Update Modal */}
      <Modal
        visible={showUpdateModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowUpdateModal(false)}
      >
        <View style={styles.modalOverlay}>
          <ScrollView style={styles.modalScrollView}>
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

              {/* Barcode Scanner Section */}
              <View style={styles.section}>
                <Text style={styles.label}>Scanned Items</Text>
                <TouchableOpacity
                  style={styles.scanButton}
                  onPress={openBarcodeScanner}
                >
                  <Ionicons name="barcode-outline" size={24} color="#007AFF" />
                  <Text style={styles.scanButtonText}>
                    {barcodeScannerAvailable ? 'Scan Barcode' : 'Enter Barcode'}
                  </Text>
                </TouchableOpacity>
                {scannedBarcodes.map((barcode, index) => (
                  <View key={index} style={styles.barcodeItem}>
                    <Text style={styles.barcodeItemText}>{barcode}</Text>
                    <TouchableOpacity onPress={() => removeBarcode(index)}>
                      <Ionicons name="close-circle" size={20} color="#FF3B30" />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>

              {/* Item Photos Section */}
              <View style={styles.section}>
                <Text style={styles.label}>Item Photos</Text>
                <TouchableOpacity style={styles.photoButton} onPress={takeItemPhoto}>
                  <Ionicons name="camera-outline" size={24} color="#007AFF" />
                  <Text style={styles.photoButtonText}>Take Photo</Text>
                </TouchableOpacity>
                <View style={styles.photoGrid}>
                  {itemPhotos.map((photo, index) => (
                    <View key={index} style={styles.photoContainer}>
                      <Image source={{ uri: photo }} style={styles.itemPhoto} />
                      <TouchableOpacity
                        style={styles.removePhotoButton}
                        onPress={() => removeItemPhoto(index)}
                      >
                        <Ionicons name="close-circle" size={24} color="#FF3B30" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              </View>

              {/* Payment Collection Section */}
              <View style={styles.section}>
                <View style={styles.switchRow}>
                  <Text style={styles.label}>Payment Collected?</Text>
                  <Switch
                    value={paymentCollected}
                    onValueChange={setPaymentCollected}
                    trackColor={{ false: '#767577', true: '#007AFF' }}
                  />
                </View>

                {paymentCollected && (
                  <>
                    <Text style={styles.label}>Payment Amount (₹) *</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="Enter amount"
                      value={paymentAmount}
                      onChangeText={setPaymentAmount}
                      keyboardType="numeric"
                    />

                    <Text style={styles.label}>Payment Method</Text>
                    <View style={styles.pickerWrapper}>
                      <Picker
                        selectedValue={paymentMethod}
                        onValueChange={(value) => setPaymentMethod(value)}
                        style={styles.picker}
                      >
                        <Picker.Item label="Cash" value="Cash" />
                        <Picker.Item label="UPI" value="UPI" />
                        <Picker.Item label="Card" value="Card" />
                        <Picker.Item label="Bank Transfer" value="Bank Transfer" />
                      </Picker>
                    </View>

                    <Text style={styles.label}>Transaction Reference</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="Transaction ID or reference"
                      value={paymentReference}
                      onChangeText={setPaymentReference}
                    />

                    <Text style={styles.label}>Payment Remarks</Text>
                    <TextInput
                      style={styles.textArea}
                      placeholder="Any additional notes..."
                      value={paymentRemarks}
                      onChangeText={setPaymentRemarks}
                      multiline
                      numberOfLines={3}
                    />
                  </>
                )}
              </View>

              <TouchableOpacity style={styles.submitButton} onPress={handleUpdateStatus}>
                <Text style={styles.submitButtonText}>Submit Update</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Barcode Scanner Modal */}
      {barcodeScannerAvailable && BarCodeScanner && (
        <Modal
          visible={showScannerModal}
          animationType="slide"
          onRequestClose={() => setShowScannerModal(false)}
        >
          <View style={styles.scannerContainer}>
            <View style={styles.scannerHeader}>
              <Text style={styles.scannerTitle}>Scan Barcode</Text>
              <TouchableOpacity onPress={() => setShowScannerModal(false)}>
                <Ionicons name="close" size={32} color="#fff" />
              </TouchableOpacity>
            </View>
            {hasPermission ? (
              <BarCodeScanner
                onBarCodeScanned={handleBarCodeScanned}
                style={StyleSheet.absoluteFillObject}
              />
            ) : (
              <View style={styles.centerContainer}>
                <Text style={styles.errorText}>Camera permission not granted</Text>
              </View>
            )}
          </View>
        </Modal>
      )}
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
  updateItem: {
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5EA',
    paddingVertical: 12,
  },
  updateHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  updateStaff: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
  },
  updateTime: {
    fontSize: 14,
    color: '#8E8E93',
  },
  updateStatus: {
    fontSize: 14,
    color: '#007AFF',
    marginBottom: 4,
  },
  updateNotes: {
    fontSize: 14,
    color: '#3C3C43',
    marginBottom: 4,
  },
  updateExpense: {
    fontSize: 14,
    color: '#FF9500',
    fontWeight: '500',
  },
  updateLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000',
    marginTop: 8,
    marginBottom: 4,
  },
  barcodeList: {
    marginTop: 8,
  },
  barcodeText: {
    fontSize: 13,
    color: '#3C3C43',
    marginLeft: 8,
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  updatePhoto: {
    width: 80,
    height: 80,
    borderRadius: 8,
  },
  paymentInfo: {
    backgroundColor: '#E8F5E9',
    padding: 12,
    borderRadius: 8,
    marginTop: 8,
  },
  paymentLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2E7D32',
  },
  paymentAmount: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1B5E20',
    marginTop: 4,
  },
  paymentMethod: {
    fontSize: 14,
    color: '#388E3C',
    marginTop: 2,
  },
  paymentRef: {
    fontSize: 12,
    color: '#66BB6A',
    marginTop: 4,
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
  },
  modalScrollView: {
    flex: 1,
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 24,
    marginTop: 60,
    minHeight: '90%',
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
  section: {
    marginBottom: 24,
  },
  scanButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 2,
    borderColor: '#007AFF',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  scanButtonText: {
    color: '#007AFF',
    fontSize: 16,
    fontWeight: '600',
  },
  barcodeItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F2F2F7',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  barcodeItemText: {
    fontSize: 14,
    color: '#000',
  },
  photoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 2,
    borderColor: '#007AFF',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  photoButtonText: {
    color: '#007AFF',
    fontSize: 16,
    fontWeight: '600',
  },
  photoContainer: {
    position: 'relative',
  },
  itemPhoto: {
    width: 100,
    height: 100,
    borderRadius: 8,
  },
  removePhotoButton: {
    position: 'absolute',
    top: -8,
    right: -8,
    backgroundColor: '#fff',
    borderRadius: 12,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  pickerWrapper: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    marginBottom: 16,
    backgroundColor: '#f9f9f9',
  },
  picker: {
    height: 48,
  },
  submitButton: {
    backgroundColor: '#007AFF',
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 32,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  scannerContainer: {
    flex: 1,
    backgroundColor: '#000',
  },
  scannerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    paddingTop: 60,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    zIndex: 1,
  },
  scannerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
  },
});
