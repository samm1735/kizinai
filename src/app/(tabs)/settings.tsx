import { View, Text } from 'react-native';
export default function PlaceholderScreen() {
  return (
    <View className='flex-1 items-center justify-center bg-white dark:bg-slate-950 p-6'>
      <Text className='text-lg font-bold text-slate-900 dark:text-white capitalize'>settings</Text>
      <Text className='text-sm text-slate-500 dark:text-slate-400 mt-1'>Coming up next in Day 4-5</Text>
    </View>
  );
}
