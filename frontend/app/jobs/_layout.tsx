import { Stack } from 'expo-router';

export default function JobsLayout() {
  return (
    <Stack>
      <Stack.Screen
        name="[id]"
        options={{
          headerShown: true,
          title: 'Job Details',
        }}
      />
      <Stack.Screen
        name="create"
        options={{
          headerShown: true,
          title: 'Create Job',
          presentation: 'modal',
        }}
      />
    </Stack>
  );
}
