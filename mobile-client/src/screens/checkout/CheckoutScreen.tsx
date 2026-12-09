import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useStripe } from '@stripe/stripe-react-native';

import { Button } from '@/components/ui';
import { COLORS, SPACING, FONTS, BORDER_RADIUS, SHADOWS } from '@/constants/theme';
import { apiClient } from '@/services/api';
import { PAYMENT_CURRENCY } from '@/constants/config';

export const CheckoutScreen: React.FC = () => {
  const router = useRouter();
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const { t, i18n } = useTranslation();
  
  const { initPaymentSheet, presentPaymentSheet } = useStripe();
  const [isLoading, setIsLoading] = useState(false);
  const [isBookingLoading, setIsBookingLoading] = useState(true);
  const [booking, setBooking] = useState<any>(null);

  useEffect(() => {
    let active = true;
    apiClient.getBookingById(bookingId)
      .then((data) => { if (active) setBooking(data); })
      .catch(() => { if (active) Alert.alert(t('common.error'), t('bookingJourney.bookingError')); })
      .finally(() => { if (active) setIsBookingLoading(false); });
    return () => { active = false; };
  }, [bookingId, t]);

  const currency = booking?.currency ?? PAYMENT_CURRENCY;
  const money = useMemo(() => new Intl.NumberFormat(i18n.language, { style: 'currency', currency }), [currency, i18n.language]);
  const platformFee = Number(booking?.platformFee ?? 0);
  const total = Number(booking?.totalPrice ?? NaN);
  const canPay = Number.isFinite(total) && total > 0;
  const professionalName = [booking?.professional?.user?.firstName, booking?.professional?.user?.lastName].filter(Boolean).join(' ');
  const serviceName = booking?.bookingServices?.map((item: any) => item.service?.name).filter(Boolean).join(', ');
  const scheduledDate = booking?.scheduledDate ? new Date(booking.scheduledDate).toLocaleString(i18n.language) : '';
  const bookingAddress = [booking?.address, booking?.city, booking?.state, booking?.postalCode].filter(Boolean).join(', ');

  const handlePayment = async () => {
    if (!canPay || isLoading) return;
    // Provider-backed card payment is the only supported checkout method.
    setIsLoading(true);
    try {
      // Fetch payment intent from backend
      const response = await apiClient.createPaymentIntent(bookingId);
      
      // Initialize payment sheet
      const { error: initError } = await initPaymentSheet({
        paymentIntentClientSecret: response.clientSecret,
        merchantDisplayName: 'Home Services',
        returnURL: 'homeservices-client://checkout',
      });

      if (initError) {
        throw new Error(initError.message);
      }

      // Present payment sheet
      const { error: paymentError } = await presentPaymentSheet();

      if (paymentError) {
        throw new Error(paymentError.message);
      }

      await apiClient.confirmPayment(bookingId, response.paymentIntentId);

      Alert.alert(t('bookingJourney.received'));
      router.push(`/booking/${bookingId}`);
    } catch {
      Alert.alert(t('bookingJourney.paymentError'), t('bookingJourney.tryAgain'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('common.goBack')} hitSlop={12}>
          <Ionicons name="arrow-back" size={24} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('bookingJourney.checkout')}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Booking Summary */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('bookingJourney.summary')}</Text>
          <View style={styles.summaryCard}>
            <View style={styles.summaryRow}>
              <Ionicons name="person-outline" size={20} color={COLORS.primary} />
              <View style={styles.summaryInfo}>
                <Text style={styles.summaryLabel}>{t('common.professional')}</Text>
                <Text style={styles.summaryValue}>{professionalName}</Text>
              </View>
            </View>
            <View style={styles.divider} />
            <View style={styles.summaryRow}>
              <Ionicons name="construct-outline" size={20} color={COLORS.primary} />
              <View style={styles.summaryInfo}>
                <Text style={styles.summaryLabel}>{t('bookingJourney.service')}</Text>
                <Text style={styles.summaryValue}>{serviceName}</Text>
              </View>
            </View>
            <View style={styles.divider} />
            <View style={styles.summaryRow}>
              <Ionicons name="calendar-outline" size={20} color={COLORS.primary} />
              <View style={styles.summaryInfo}>
                <Text style={styles.summaryLabel}>{t('common.dateTime')}</Text>
                <Text style={styles.summaryValue}>{scheduledDate}</Text>
              </View>
            </View>
            <View style={styles.divider} />
            <View style={styles.summaryRow}>
              <Ionicons name="location-outline" size={20} color={COLORS.primary} />
              <View style={styles.summaryInfo}>
                <Text style={styles.summaryLabel}>{t('common.location')}</Text>
                <Text style={styles.summaryValue}>{bookingAddress}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Payment Method */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('common.payment')}</Text>
          
          <View
            style={[styles.paymentOption, styles.paymentOptionSelected]}
            accessible
            accessibilityLabel={t('bookingJourney.cardLabel')}
          >
            <View style={styles.paymentOptionLeft}>
              <Ionicons 
                name="card-outline" 
                size={24} 
                color={COLORS.primary}
              />
              <Text style={[styles.paymentOptionText, styles.paymentOptionTextSelected]}>
                {t('bookingJourney.card')}
              </Text>
            </View>
            <Ionicons 
              name="radio-button-on"
              size={24} 
              color={COLORS.primary}
            />
          </View>
        </View>

        {/* Price Breakdown */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('bookingJourney.price')}</Text>
          <View style={styles.priceCard}>
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>{t('bookingJourney.serviceCost')}</Text>
              <Text style={styles.priceValue}>{canPay ? money.format(total - platformFee) : '—'}</Text>
            </View>
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>{t('bookingJourney.fee')}</Text>
              <Text style={styles.priceValue}>{money.format(platformFee)}</Text>
            </View>
            <View style={styles.divider} />
            <View style={[styles.priceRow, styles.totalRow]}>
              <Text style={styles.totalLabel}>{t('bookingJourney.total')}</Text>
              <Text style={styles.totalValue}>{canPay ? money.format(total) : '—'}</Text>
            </View>
          </View>
        </View>

        {/* Security Notice */}
        <View style={styles.securityNotice}>
          <Ionicons name="shield-checkmark" size={24} color={COLORS.success} />
          <Text style={styles.securityText}>
            {t('bookingJourney.whatNext')}
          </Text>
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Bottom Action Bar */}
      <View style={styles.bottomBar}>
        <View style={styles.totalContainer}>
          <Text style={styles.totalLabelSmall}>{t('bookingJourney.total')}</Text>
          <Text style={styles.totalValueSmall}>{canPay ? money.format(total) : '—'}</Text>
        </View>
        <Button
          title={canPay ? t('bookingJourney.pay', { amount: money.format(total) }) : t('common.payment')}
          onPress={handlePayment}
          disabled={isLoading || isBookingLoading || !canPay}
          style={[styles.payButton, styles.raisedAction]}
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
  section: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.lg,
  },
  sectionTitle: {
    fontSize: FONTS.sizes.lg,
    fontWeight: FONTS.weights.bold,
    color: COLORS.textPrimary,
    marginBottom: SPACING.md,
  },
  summaryCard: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.lg,
    ...SHADOWS.sm,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.md,
  },
  summaryInfo: {
    marginLeft: SPACING.md,
    flex: 1,
  },
  summaryLabel: {
    fontSize: FONTS.sizes.xs,
    color: COLORS.textTertiary,
    marginBottom: SPACING.xxs,
  },
  summaryValue: {
    fontSize: FONTS.sizes.md,
    color: COLORS.textPrimary,
    fontWeight: FONTS.weights.medium,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
  },
  paymentOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
    borderWidth: 2,
    borderColor: COLORS.border,
  },
  paymentOptionSelected: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryTransparent,
  },
  paymentOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  paymentOptionText: {
    fontSize: FONTS.sizes.md,
    color: COLORS.textSecondary,
    fontWeight: FONTS.weights.medium,
    marginLeft: SPACING.md,
  },
  paymentOptionTextSelected: {
    color: COLORS.primary,
  },
  priceCard: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.lg,
    ...SHADOWS.sm,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: SPACING.sm,
  },
  priceLabel: {
    fontSize: FONTS.sizes.md,
    color: COLORS.textSecondary,
  },
  priceValue: {
    fontSize: FONTS.sizes.md,
    fontWeight: FONTS.weights.semibold,
    color: COLORS.textPrimary,
  },
  totalRow: {
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 2,
    borderTopColor: COLORS.border,
  },
  totalLabel: {
    fontSize: FONTS.sizes.lg,
    fontWeight: FONTS.weights.bold,
    color: COLORS.textPrimary,
  },
  totalValue: {
    fontSize: FONTS.sizes.xl,
    fontWeight: FONTS.weights.bold,
    color: COLORS.primary,
  },
  securityNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.successTransparent,
    marginHorizontal: SPACING.lg,
    padding: SPACING.md,
    borderRadius: BORDER_RADIUS.md,
  },
  securityText: {
    fontSize: FONTS.sizes.sm,
    color: COLORS.success,
    marginLeft: SPACING.sm,
    flex: 1,
    lineHeight: 20,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  totalContainer: {
    flex: 1,
  },
  totalLabelSmall: {
    fontSize: FONTS.sizes.xs,
    color: COLORS.textTertiary,
  },
  totalValueSmall: {
    fontSize: FONTS.sizes.xl,
    fontWeight: FONTS.weights.bold,
    color: COLORS.textPrimary,
  },
  payButton: {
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
