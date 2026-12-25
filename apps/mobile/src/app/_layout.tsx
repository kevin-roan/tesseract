import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { ThemeProvider } from 'expo-router/react-navigation';

import { useAfterLaunch } from '@/hooks/use-after-launch';
import { useAppReady } from '@/hooks/use-app-ready';
import { useNavigationTheme } from '@/hooks/use-navigation-theme';
import { usePortraitLock } from '@/hooks/use-orientation-lock';
import { useStackOptions } from '@/hooks/use-stack-options';
import { useSandboxSwitch } from '@/hooks/use-sandbox-switch';
import { LaunchIntro } from '@/features/launch-intro';
import { useAppScheme } from '@/features/settings/hooks/use-app-scheme';
import { useWidgetReset } from '@/features/widgets/hooks/use-widget-reset';
import AppProviders from '@/providers/app-providers';
import DeferredHosts from '@/components/deferred-hosts';
import SchemeScope from '@/components/scheme-scope';
import { BannerSpaceProvider, BannerSpaceView } from '@/components/ui/banner';
import SelectTextHost from '@/components/ui/select-text-sheet';
import ToastHost from '@/components/ui/toast';
import { beginLaunch, endLaunch } from '@/lib/launch';
import { captureConsole, createLogger } from '@/lib/logger';
import { initLogStorage } from '@/lib/logger/storage';
import { initMonitoring, useMonitoredNavigation, withMonitoring } from '@/lib/monitoring';

initMonitoring();
captureConsole();
initLogStorage();
createLogger('app').info('launch');

beginLaunch();

function RootNavigator() {
  const navigationTheme = useNavigationTheme();
  const screenOptions = useStackOptions();
  const { ready, paired } = useAppReady();
  useSandboxSwitch();
  const afterLaunch = useAfterLaunch();
  useWidgetReset(ready && !paired);

  useEffect(() => {
    if (ready) endLaunch();
  }, [ready]);

  if (!ready) return null;

  return (
    <ThemeProvider value={navigationTheme}>
      <BannerSpaceProvider>
        <BannerSpaceView>
          <Stack screenOptions={screenOptions}>
            <Stack.Protected guard={paired}>
              <Stack.Screen name="(tabs)" options={{ animation: 'none', title: 'Tesseract' }} />
              <Stack.Screen name="sandbox/display" options={{ gestureEnabled: false, title: 'Display' }} />
              <Stack.Screen name="sandbox/preview" options={{ title: 'Preview' }} />
              <Stack.Screen name="sandbox/terminal/[id]" options={{ gestureEnabled: false, title: 'Terminal' }} />
              <Stack.Screen name="sandbox/terminals" options={{ title: 'Terminals' }} />
              <Stack.Screen name="sandbox/projects/new" options={{ title: 'New project' }} />
              <Stack.Screen name="sandbox/projects/[id]" options={{ title: 'Project' }} />
              <Stack.Screen name="sandbox/files/[id]" options={{ title: 'Files' }} />
              <Stack.Screen name="sandbox/file/[id]" options={{ title: 'File' }} />
              <Stack.Screen name="sandbox/builds/[id]" options={{ title: 'Build' }} />
              <Stack.Screen name="sandbox/agent/[id]" options={{ title: 'Agent run' }} />
              <Stack.Screen name="sandbox/issues/index" options={{ title: 'Issues' }} />
              <Stack.Screen name="sandbox/issues/[id]" options={{ title: 'Issue' }} />
              <Stack.Screen name="sandbox/claude" options={{ title: 'Claude accounts' }} />
              <Stack.Screen name="sandbox/activity" options={{ title: 'Activity' }} />
              <Stack.Screen name="settings/index" options={{ title: 'Settings' }} />
              <Stack.Screen name="settings/appearance" options={{ title: 'Appearance' }} />
              <Stack.Screen name="settings/voice" options={{ title: 'Speech to text' }} />
              <Stack.Screen name="settings/providers/index" options={{ title: 'Providers' }} />
              <Stack.Screen name="settings/providers/[id]" options={{ title: 'Provider' }} />
              <Stack.Screen name="settings/add-provider" options={{ title: 'Add provider' }} />
              <Stack.Screen name="settings/about" options={{ title: 'About' }} />
              <Stack.Screen name="inbox" options={{ title: 'Inbox' }} />
              <Stack.Screen name="files" options={{ title: 'Files' }} />
              <Stack.Screen name="chats/index" options={{ title: 'Chats' }} />
              <Stack.Screen name="chats/[id]" options={{ title: 'Continue chat' }} />
              <Stack.Screen name="verdicts/index" options={{ title: 'Verdicts' }} />
              <Stack.Screen name="verdicts/[id]" options={{ title: 'Verdict' }} />
              <Stack.Screen name="verdicts/new" options={{ presentation: 'modal', title: 'New verdict' }} />
              <Stack.Screen name="brain/index" options={{ title: 'Tesseract Brain' }} />
              <Stack.Screen name="brain/[id]" options={{ title: 'Context' }} />
              <Stack.Screen name="brain/new" options={{ title: 'New context' }} />
              <Stack.Screen name="analytics/index" options={{ title: 'Analytics' }} />
              <Stack.Screen name="analytics/projects/[id]" options={{ title: 'Project usage' }} />
              <Stack.Screen name="island/[action]" options={{ animation: 'none', title: 'Island' }} />
              <Stack.Screen name="island/run/[id]" options={{ animation: 'none', title: 'Island' }} />
            </Stack.Protected>
            <Stack.Protected guard={!paired}>
              <Stack.Screen name="(onboarding)" options={{ animation: 'fade' }} />
            </Stack.Protected>
            <Stack.Screen name="pair" options={{ presentation: 'modal', title: 'Add a computer' }} />
            <Stack.Screen name="host/index" options={{ title: 'Host shell' }} />
            <Stack.Screen name="host/terminal/[id]" options={{ gestureEnabled: false, title: 'Host shell' }} />
            <Stack.Screen name="host/android" options={{ gestureEnabled: false, title: 'Android emulator' }} />
            <Stack.Screen name="host/ios" options={{ gestureEnabled: false, title: 'iOS Simulator' }} />
            <Stack.Screen name="host/desktop/index" options={{ title: 'Screens & windows' }} />
            <Stack.Screen name="host/desktop/view" options={{ gestureEnabled: false, title: 'Remote desktop' }} />
            <Stack.Screen name="host/run" options={{ title: 'Run on host' }} />
            <Stack.Screen name="host/stream" options={{ title: 'Stream settings' }} />
          </Stack>
        </BannerSpaceView>
        <ToastHost />
        <SelectTextHost />
        {paired && afterLaunch ? <DeferredHosts /> : null}
      </BannerSpaceProvider>
      <LaunchIntro />
    </ThemeProvider>
  );
}

function RootLayout() {
  usePortraitLock();
  useMonitoredNavigation();
  const scheme = useAppScheme();

  return (
    <AppProviders>
      <SchemeScope scheme={scheme}>
        <RootNavigator />
      </SchemeScope>
    </AppProviders>
  );
}

export default withMonitoring(RootLayout);
