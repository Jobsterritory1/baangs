import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Image,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../../contexts/AuthContext';
import api from '../../utils/api';
import { format } from 'date-fns';

interface AttendanceRecord {
  id: string;
  date: string;
  checkin_time: string;
  checkout_time?: string;
  checkin_photo: string;
  checkout_photo?: string;
  checkin_remarks?: string;
  checkout_remarks?: string;
}

export default function AttendanceScreen() {
  const [loading, setLoading] = useState(false);
  const [todayAttendance, setTodayAttendance] = useState<AttendanceRecord | null>(null);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [remarks, setRemarks] = useState('');
  const { user } = useAuth();

  useEffect(() => {
    fetchTodayAttendance();
    requestPermissions();
  }, []);

  const requestPermissions = async () => {
    const { status: locationStatus } = await Location.requestForegroundPermissionsAsync();
    const { status: cameraStatus } = await ImagePicker.requestCameraPermissionsAsync();
    
    if (locationStatus !== 'granted' || cameraStatus !== 'granted') {
      Alert.alert(
        'Permissions Required',
        'Please enable location and camera permissions for attendance tracking'
      );
    }
  };

  const fetchTodayAttendance = async () => {
    if (!user?.staff_id) return;
    
    try {
      const response = await api.get(`/attendance/today/${user.staff_id}`);
      setTodayAttendance(response.data);
    } catch (error) {
      console.error('Error fetching attendance:', error);
    }
  };

  const takePhoto = async () => {
    try {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.5,
        base64: true,
      });

      if (!result.canceled && result.assets[0].base64) {
        setPhotoUri(`data:image/jpeg;base64,${result.assets[0].base64}`);
      }
    } catch (error) {
      console.error('Error taking photo:', error);
      Alert.alert('Error', 'Failed to take photo');
    }
  };

  const handleCheckIn = async () => {
    if (!photoUri) {
      Alert.alert('Photo Required', 'Please take a photo for check-in');
      return;
    }

    if (!user?.staff_id) {
      Alert.alert('Error', 'Staff ID not found. Please contact admin.');
      return;
    }

    setLoading(true);
    try {
      // Check location permission
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Location permission is required for attendance');
        setLoading(false);
        return;
      }

      // Get location
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      
      const response = await api.post('/attendance/checkin', {
        staff_id: user.staff_id,
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        photo: photoUri,
        remarks: remarks,
      });

      // Fetch updated attendance
      await fetchTodayAttendance();
      setPhotoUri(null);
      setRemarks('');
      Alert.alert('Success', 'Checked in successfully');
    } catch (error: any) {
      console.error('Error checking in:', error);
      const message = error.response?.data?.detail || 'Failed to check in';
      Alert.alert('Error', message);
    } finally {
      setLoading(false);
    }
  };

  const handleCheckOut = async () => {
    if (!photoUri) {
      Alert.alert('Photo Required', 'Please take a photo for check-out');
      return;
    }

    if (!todayAttendance?.id) {
      Alert.alert('Error', 'No check-in record found');
      return;
    }

    setLoading(true);
    try {
      // Get location
      const location = await Location.getCurrentPositionAsync({});
      
      const response = await api.post('/attendance/checkout', {
        attendance_id: todayAttendance.id,
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        photo: photoUri,
        remarks: remarks,
      });

      setTodayAttendance(response.data);
      setPhotoUri(null);
      setRemarks('');
      Alert.alert('Success', 'Checked out successfully');
    } catch (error: any) {
      console.error('Error checking out:', error);
      Alert.alert('Error', error.response?.data?.detail || 'Failed to check out');
    } finally {
      setLoading(false);
    }
  };

  const isCheckedIn = todayAttendance && !todayAttendance.checkout_time;
  const isCheckedOut = todayAttendance?.checkout_time;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.statusCard}>
        <View style={styles.statusHeader}>
          <Ionicons
            name={isCheckedOut ? 'checkmark-circle' : isCheckedIn ? 'time' : 'radio-button-off'}
            size={48}
            color={isCheckedOut ? '#34C759' : isCheckedIn ? '#007AFF' : '#8E8E93'}
          />
          <Text style={styles.statusTitle}>
            {isCheckedOut ? 'Checked Out' : isCheckedIn ? 'Checked In' : 'Not Checked In'}
          </Text>
        </View>

        {todayAttendance && (
          <View style={styles.timeContainer}>
            <View style={styles.timeRow}>
              <Text style={styles.timeLabel}>Check-in:</Text>
              <Text style={styles.timeValue}>
                {format(new Date(todayAttendance.checkin_time), 'hh:mm a')}
              </Text>
            </View>
            {todayAttendance.checkout_time && (
              <View style={styles.timeRow}>
                <Text style={styles.timeLabel}>Check-out:</Text>
                <Text style={styles.timeValue}>
                  {format(new Date(todayAttendance.checkout_time), 'hh:mm a')}
                </Text>
              </View>
            )}
          </View>
        )}
      </View>

      {!isCheckedOut && (
        <View style={styles.actionCard}>
          <Text style={styles.actionTitle}>
            {isCheckedIn ? 'Check Out' : 'Check In'}
          </Text>

          <TouchableOpacity style={styles.photoButton} onPress={takePhoto}>
            {photoUri ? (
              <Image source={{ uri: photoUri }} style={styles.photoPreview} />
            ) : (
              <View style={styles.photoPlaceholder}>
                <Ionicons name="camera" size={48} color="#007AFF" />
                <Text style={styles.photoText}>Take Photo</Text>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={isCheckedIn ? handleCheckOut : handleCheckIn}
            disabled={loading || !photoUri}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>
                {isCheckedIn ? 'Check Out' : 'Check In'}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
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
  statusCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 24,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  statusHeader: {
    alignItems: 'center',
    marginBottom: 16,
  },
  statusTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#000',
    marginTop: 12,
  },
  timeContainer: {
    borderTopWidth: 1,
    borderTopColor: '#E5E5EA',
    paddingTop: 16,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  timeLabel: {
    fontSize: 16,
    color: '#8E8E93',
  },
  timeValue: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
  },
  actionCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  actionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#000',
    marginBottom: 16,
    textAlign: 'center',
  },
  photoButton: {
    marginBottom: 16,
  },
  photoPreview: {
    width: '100%',
    height: 200,
    borderRadius: 12,
  },
  photoPlaceholder: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    backgroundColor: '#F2F2F7',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#007AFF',
    borderStyle: 'dashed',
  },
  photoText: {
    fontSize: 16,
    color: '#007AFF',
    marginTop: 8,
  },
  button: {
    backgroundColor: '#007AFF',
    borderRadius: 8,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
