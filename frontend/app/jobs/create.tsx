import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Picker } from '@react-native-picker/picker';
import api from '../../utils/api';

interface Staff {
  id: string;
  name: string;
}

export default function CreateJobScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [staffList, setStaffList] = useState<Staff[]>([]);
  
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [location, setLocation] = useState('');
  const [siteType, setSiteType] = useState('');
  const [workType, setWorkType] = useState('Installation');
  const [complaint, setComplaint] = useState('');
  const [priority, setPriority] = useState('medium');
  const [scheduledDate, setScheduledDate] = useState('');
  const [assignedStaffId, setAssignedStaffId] = useState('');

  useEffect(() => {
    fetchStaff();
    // Set today's date as default
    const today = new Date().toISOString().split('T')[0];
    setScheduledDate(today);
  }, []);

  const fetchStaff = async () => {
    try {
      const response = await api.get('/staff');
      setStaffList(response.data);
    } catch (error) {
      console.error('Error fetching staff:', error);
    }
  };

  const searchCustomer = async () => {
    if (customerPhone.length < 10) return;
    
    try {
      const response = await api.get(`/customers/search?phone=${customerPhone}`);
      if (response.data) {
        setCustomerName(response.data.name);
        setLocation(response.data.location);
        setSiteType(response.data.site_type);
        Alert.alert('Customer Found', 'Existing customer details loaded');
      }
    } catch (error) {
      console.log('New customer');
    }
  };

  const handleCreateJob = async () => {
    // Validation
    if (!customerPhone || !customerName || !location || !siteType || !workType || !complaint || !scheduledDate) {
      Alert.alert('Error', 'Please fill in all required fields');
      return;
    }

    if (customerPhone.length < 10) {
      Alert.alert('Error', 'Please enter a valid phone number');
      return;
    }

    setLoading(true);
    try {
      await api.post('/jobs', {
        customer_phone: customerPhone,
        customer_name: customerName,
        location,
        site_type: siteType,
        work_type: workType,
        complaint,
        priority,
        scheduled_date: scheduledDate,
        assigned_staff_id: assignedStaffId || null,
      });

      Alert.alert('Success', 'Job created successfully', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (error: any) {
      console.error('Error creating job:', error);
      Alert.alert('Error', error.response?.data?.detail || 'Failed to create job');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Customer Information</Text>
          
          <Text style={styles.label}>Phone Number *</Text>
          <View style={styles.phoneContainer}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="10-digit phone number"
              value={customerPhone}
              onChangeText={setCustomerPhone}
              keyboardType="phone-pad"
              maxLength={10}
            />
            <TouchableOpacity style={styles.searchButton} onPress={searchCustomer}>
              <Ionicons name="search" size={24} color="#007AFF" />
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>Customer Name *</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter customer name"
            value={customerName}
            onChangeText={setCustomerName}
          />

          <Text style={styles.label}>Location *</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter location/address"
            value={location}
            onChangeText={setLocation}
            multiline
          />

          <Text style={styles.label}>Site Type *</Text>
          <View style={styles.pickerWrapper}>
            <Picker
              selectedValue={siteType}
              onValueChange={(value) => setSiteType(value)}
              style={styles.picker}
            >
              <Picker.Item label="Select site type..." value="" />
              <Picker.Item label="Residential" value="Residential" />
              <Picker.Item label="Commercial" value="Commercial" />
              <Picker.Item label="Industrial" value="Industrial" />
              <Picker.Item label="Government" value="Government" />
            </Picker>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Job Details</Text>

          <Text style={styles.label}>Work Type *</Text>
          <View style={styles.pickerWrapper}>
            <Picker
              selectedValue={workType}
              onValueChange={(value) => setWorkType(value)}
              style={styles.picker}
            >
              <Picker.Item label="Installation" value="Installation" />
              <Picker.Item label="Maintenance" value="Maintenance" />
              <Picker.Item label="Repair" value="Repair" />
              <Picker.Item label="Upgrade" value="Upgrade" />
            </Picker>
          </View>

          <Text style={styles.label}>Complaint/Description *</Text>
          <TextInput
            style={styles.textArea}
            placeholder="Enter complaint or job description"
            value={complaint}
            onChangeText={setComplaint}
            multiline
            numberOfLines={4}
          />

          <Text style={styles.label}>Priority *</Text>
          <View style={styles.pickerWrapper}>
            <Picker
              selectedValue={priority}
              onValueChange={(value) => setPriority(value)}
              style={styles.picker}
            >
              <Picker.Item label="Low" value="low" />
              <Picker.Item label="Medium" value="medium" />
              <Picker.Item label="High" value="high" />
              <Picker.Item label="Urgent" value="urgent" />
            </Picker>
          </View>

          <Text style={styles.label}>Scheduled Date *</Text>
          <TextInput
            style={styles.input}
            placeholder="YYYY-MM-DD"
            value={scheduledDate}
            onChangeText={setScheduledDate}
          />

          <Text style={styles.label}>Assign Technician</Text>
          <View style={styles.pickerWrapper}>
            <Picker
              selectedValue={assignedStaffId}
              onValueChange={(value) => setAssignedStaffId(value)}
              style={styles.picker}
            >
              <Picker.Item label="Unassigned" value="" />
              {staffList.map((staff) => (
                <Picker.Item key={staff.id} label={staff.name} value={staff.id} />
              ))}
            </Picker>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.createButton, loading && styles.createButtonDisabled]}
          onPress={handleCreateJob}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.createButtonText}>Create Job</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F2F7',
  },
  content: {
    padding: 16,
  },
  section: {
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
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#000',
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000',
    marginBottom: 8,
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
  phoneContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  searchButton: {
    width: 48,
    height: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#007AFF',
    justifyContent: 'center',
    alignItems: 'center',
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
  createButton: {
    backgroundColor: '#007AFF',
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 32,
  },
  createButtonDisabled: {
    opacity: 0.6,
  },
  createButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
