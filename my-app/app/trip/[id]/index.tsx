import React from 'react';
import { useLocalSearchParams } from 'expo-router';

import { TripDashboard } from '../../../components/TripDashboard';

export default function TripScreen() {
  const { id } = useLocalSearchParams();
  return <TripDashboard tripId={typeof id === 'string' ? id : ''} />;
}
