import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Alert, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { PAYMENT_CURRENCY } from '@/constants/config';
import DateTimePicker from '@react-native-community/datetimepicker';

import { Button } from '@/components/ui';
import { COLORS, SPACING, FONTS, BORDER_RADIUS, SHADOWS } from '@/constants/theme';
import { apiClient } from '@/services/api';

interface ServiceItem {
  id: string;
  name: string;
  price: number;
  duration: number;
  quantity: number;
}

export const BookingFlowScreen: React.FC = () => {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const money = new Intl.NumberFormat(i18n.language, { style: 'currency', currency: PAYMENT_CURRENCY });
  const params = useLocalSearchParams<{ professionalId?: string; serviceId?: string }>();
  const { professionalId, serviceId } = params;

  const [step, setStep] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const bookingAttempt = useRef<{ payload: string; key: string } | null>(null);
  
  // Step 1: Service Selection
  const [selectedServices, setSelectedServices] = useState<ServiceItem[]>([]);

  useEffect(() => {
    if (!professionalId) return;

    apiClient.getProfessionalById(professionalId)
      .then((professional: any) => {
        const availableServices = (professional.services ?? []).map((service: any) => ({
          id: service.id,
          name: service.name,
          price: Number(service.price ?? service.basePrice ?? 0),
          duration: Number(service.duration ?? 0),
          quantity: 1,
        }));
        const selected = availableServices.find((service: ServiceItem) => service.id === serviceId)
          ?? availableServices[0];
        setSelectedServices(selected ? [selected] : []);
      })
      .catch(error => console.error('Error loading professional services:', error));
  }, [professionalId, serviceId]);

  // Step 2: Date & Time
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedTime, setSelectedTime] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);

  // Step 3: Location
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [zipCode, setZipCode] = useState('');
  const [notes, setNotes] = useState('');

  const handleNext = () => {
    if (step === 1) {
      if (selectedServices.length === 0) {
        Alert.alert(t('common.error'), t('bookingJourney.selectService'));
        return;
      }
      setStep(2);
    } else if (step === 2) {
      setStep(3);
    } else if (step === 3) {
      if (!address || !city || !state || !zipCode) {
        Alert.alert(t('common.error'), t('bookingJourney.completeAddress'));
        return;
      }
      createBooking();
    }
  };

  const createBooking = async () => {
    if (!professionalId) {
      Alert.alert(t('common.error'), t('bookingJourney.createError'));
      return;
    }

    setIsLoading(true);
    try {
      const bookingData = {
        professionalId,
        services: selectedServices.map(s => ({ serviceId: s.id, quantity: s.quantity })),
        scheduledDate: selectedDate.toISOString(),
        scheduledTime: selectedTime.toTimeString().slice(0, 5),
        address,
        city,
        state,
        zipCode,
        notes,
      };

      const payload = JSON.stringify(bookingData);
      if (bookingAttempt.current?.payload !== payload) {
        bookingAttempt.current = {
          payload,
          key: `client:booking:${Date.now()}:${Math.random().toString(36).slice(2, 14)}`,
        };
      }
      const response = await apiClient.createBooking(bookingData, bookingAttempt.current.key);
      bookingAttempt.current = null;
      
      // Navigate to checkout
      router.push(`/checkout?bookingId=${response.id}`);
    } catch (error) {
      Alert.alert(t('common.error'), t('bookingJourney.createError'));
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const renderStepIndicator = () => (
    <View style={styles.stepIndicator}>
      {[1, 2, 3].map((s) => (
        <React.Fragment key={s}>
          <View style={[styles.stepCircle, step >= s && styles.stepCircleActive]}>
            <Text style={[styles.stepNumber, step >= s && styles.stepNumberActive]}>
              {s}
            </Text>
          </View>
          {s < 3 && <View style={[styles.stepLine, step > s && styles.stepLineActive]} />}
        </React.Fragment>
      ))}
    </View>
  );

  const renderServiceSelection = () => (
    <View style={styles.stepContent}>
      <Text style={styles.stepTitle}>{t('bookingJourney.chooseService')}</Text>
      {selectedServices.map((service, index) => (
        <View key={index} style={styles.serviceCard}>
          <View style={styles.serviceHeader}>
            <Text style={styles.serviceName}>{service.name}</Text>
            <Text style={styles.servicePrice}>{money.format(service.price)}</Text>
          </View>
          <Text style={styles.serviceDuration}>{service.duration} min</Text>
          <View style={styles.quantityControl}>
            <TouchableOpacity
              style={styles.quantityButton}
              onPress={() => {
                const newServices = [...selectedServices];
                newServices[index].quantity = Math.max(1, newServices[index].quantity - 1);
                setSelectedServices(newServices);
              }}
            >
              <Ionicons name="remove" size={20} color={COLORS.primary} />
            </TouchableOpacity>
            <Text style={styles.quantityText}>{service.quantity}</Text>
            <TouchableOpacity
              style={styles.quantityButton}
              onPress={() => {
                const newServices = [...selectedServices];
                newServices[index].quantity += 1;
                setSelectedServices(newServices);
              }}
            >
              <Ionicons name="add" size={20} color={COLORS.primary} />
            </TouchableOpacity>
          </View>
        </View>
      ))}
    </View>
  );

  const renderDateTimeSelection = () => (
    <View style={styles.stepContent}>
      <Text style={styles.stepTitle}>{t('bookingJourney.chooseTime')}</Text>
      
      <TouchableOpacity
        style={styles.dateTimeCard}
        onPress={() => setShowDatePicker(true)}
      >
        <Ionicons name="calendar-outline" size={24} color={COLORS.primary} />
        <View style={styles.dateTimeInfo}>
          <Text style={styles.dateTimeLabel}>{t('bookingJourney.date')}</Text>
          <Text style={styles.dateTimeValue}>
            {selectedDate.toLocaleDateString(i18n.language, {
              weekday: 'long', 
              year: 'numeric', 
              month: 'long', 
              day: 'numeric' 
            })}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={24} color={COLORS.gray400} />
      </TouchableOpacity>

      {showDatePicker && Platform.OS !== 'web' && (
        <DateTimePicker
          value={selectedDate}
          mode="date"
          display="default"
          minimumDate={new Date()}
          onChange={(event, date) => {
            setShowDatePicker(false);
            if (date) setSelectedDate(date);
          }}
        />
      )}

      {Platform.OS === 'web' && showDatePicker && (
        <input
          type="date"
          value={selectedDate.toISOString().split('T')[0]}
          onChange={(e) => {
            const newDate = new Date(e.target.value);
            if (!isNaN(newDate.getTime())) setSelectedDate(newDate);
            setShowDatePicker(false);
          }}
          style={{ marginTop: 10 }}
        />
      )}

      <TouchableOpacity
        style={styles.dateTimeCard}
        onPress={() => setShowTimePicker(true)}
      >
        <Ionicons name="time-outline" size={24} color={COLORS.primary} />
        <View style={styles.dateTimeInfo}>
          <Text style={styles.dateTimeLabel}>{t('bookingJourney.time')}</Text>
          <Text style={styles.dateTimeValue}>
            {selectedTime.toLocaleTimeString(i18n.language, {
              hour: '2-digit', 
              minute: '2-digit' 
            })}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={24} color={COLORS.gray400} />
      </TouchableOpacity>

      {showTimePicker && Platform.OS !== 'web' && (
        <DateTimePicker
          value={selectedTime}
          mode="time"
          display="default"
          onChange={(event, time) => {
            setShowTimePicker(false);
            if (time) setSelectedTime(time);
          }}
        />
      )}

      {Platform.OS === 'web' && showTimePicker && (
        <input
          type="time"
          value={selectedTime.toTimeString().slice(0, 5)}
          onChange={(e) => {
            const [hours, minutes] = e.target.value.split(':');
            const newTime = new Date();
            newTime.setHours(parseInt(hours, 10));
            newTime.setMinutes(parseInt(minutes, 10));
            setSelectedTime(newTime);
            setShowTimePicker(false);
          }}
          style={{ marginTop: 10 }}
        />
      )}
    </View>
  );

  const renderLocationForm = () => (
    <View style={styles.stepContent}>
      <Text style={styles.stepTitle}>{t('bookingJourney.addressTitle')}</Text>
      
      <TextInput
        style={styles.input}
        placeholder={t('bookingJourney.address')}
        value={address}
        onChangeText={setAddress}
        placeholderTextColor={COLORS.gray400}
      />
      
      <View style={styles.row}>
        <TextInput
          style={[styles.input, styles.halfInput]}
          placeholder={t('bookingJourney.city')}
          value={city}
          onChangeText={setCity}
          placeholderTextColor={COLORS.gray400}
        />
        
        <TextInput
          style={[styles.input, styles.halfInput]}
          placeholder={t('bookingJourney.region')}
          value={state}
          onChangeText={setState}
          placeholderTextColor={COLORS.gray400}
        />
      </View>

      <TextInput
        style={styles.input}
        placeholder={t('bookingJourney.postalCode')}
        value={zipCode}
        onChangeText={setZipCode}
        keyboardType="number-pad"
        placeholderTextColor={COLORS.gray400}
      />

      <TextInput
        style={[styles.input, styles.notesInput]}
        placeholder={t('bookingJourney.notes')}
        value={notes}
        onChangeText={setNotes}
        multiline
        numberOfLines={4}
        textAlignVertical="top"
        placeholderTextColor={COLORS.gray400}
      />

      <View style={styles.summaryCard}>
        <Text style={styles.summaryLabel}>{t('bookingJourney.priceNotice')}</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => (step > 1 ? setStep(step - 1) : router.back())}>
          <Ionicons name="arrow-back" size={24} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('bookingJourney.title')}</Text>
        <View style={{ width: 40 }} />
      </View>

      {renderStepIndicator()}

      <ScrollView showsVerticalScrollIndicator={false}>
        {step === 1 && renderServiceSelection()}
        {step === 2 && renderDateTimeSelection()}
        {step === 3 && renderLocationForm()}
      </ScrollView>

      {/* Bottom Action Bar */}
      <View style={styles.bottomBar}>
        <Button
          title={t(step === 3 ? 'bookingJourney.review' : 'bookingJourney.next')}
          onPress={handleNext}
          disabled={isLoading}
          style={[styles.continueButton, styles.raisedAction]}
        />
      </View>

      {isLoading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  raisedAction: { borderRadius: BORDER_RADIUS.full, ...SHADOWS.md },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.surface,
  },
  headerTitle: {
    fontSize: FONTS.sizes.lg,
    fontWeight: FONTS.weights.bold,
    color: COLORS.textPrimary,
  },
  stepIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.lg,
    backgroundColor: COLORS.surface,
  },
  stepCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.gray200,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepCircleActive: {
    backgroundColor: COLORS.primary,
  },
  stepNumber: {
    fontSize: FONTS.sizes.sm,
    fontWeight: FONTS.weights.semibold,
    color: COLORS.textTertiary,
  },
  stepNumberActive: {
    color: COLORS.white,
  },
  stepLine: {
    flex: 1,
    height: 2,
    backgroundColor: COLORS.gray200,
    marginHorizontal: SPACING.sm,
  },
  stepLineActive: {
    backgroundColor: COLORS.primary,
  },
  stepContent: {
    padding: SPACING.lg,
  },
  stepTitle: {
    fontSize: FONTS.sizes.xl,
    fontWeight: FONTS.weights.bold,
    color: COLORS.textPrimary,
    marginBottom: SPACING.lg,
  },
  serviceCard: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
    ...SHADOWS.sm,
  },
  serviceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  serviceName: {
    fontSize: FONTS.sizes.md,
    fontWeight: FONTS.weights.semibold,
    color: COLORS.textPrimary,
  },
  servicePrice: {
    fontSize: FONTS.sizes.lg,
    fontWeight: FONTS.weights.bold,
    color: COLORS.primary,
  },
  serviceDuration: {
    fontSize: FONTS.sizes.sm,
    color: COLORS.textSecondary,
    marginBottom: SPACING.md,
  },
  quantityControl: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  quantityButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primaryTransparent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quantityText: {
    fontSize: FONTS.sizes.lg,
    fontWeight: FONTS.weights.semibold,
    color: COLORS.textPrimary,
    marginHorizontal: SPACING.lg,
  },
  dateTimeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
    ...SHADOWS.sm,
  },
  dateTimeInfo: {
    flex: 1,
    marginLeft: SPACING.md,
  },
  dateTimeLabel: {
    fontSize: FONTS.sizes.xs,
    color: COLORS.textTertiary,
    marginBottom: SPACING.xxs,
  },
  dateTimeValue: {
    fontSize: FONTS.sizes.md,
    fontWeight: FONTS.weights.semibold,
    color: COLORS.textPrimary,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.md,
    padding: SPACING.md,
    fontSize: FONTS.sizes.md,
    color: COLORS.textPrimary,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  row: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  halfInput: {
    flex: 1,
  },
  notesInput: {
    height: 100,
  },
  summaryCard: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.lg,
    marginTop: SPACING.lg,
    ...SHADOWS.sm,
  },
  summaryLabel: {
    fontSize: FONTS.sizes.md,
    color: COLORS.textSecondary,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  continueButton: {
    flex: 2,
    marginLeft: SPACING.md,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255,255,255,0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
