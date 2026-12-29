/** A line that only tells something. */

import { View } from 'react-native';

import { Row } from './row';

/** Something to read, as tall as the rows that open something. */
export const Line = (props: { label: string; value: string }) => (
  <View style={{ minHeight: 44, justifyContent: 'center' }}>
    <Row {...props} />
  </View>
);
