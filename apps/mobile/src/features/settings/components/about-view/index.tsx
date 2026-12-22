import { ArrowClockwiseIcon, ArrowsClockwiseIcon, PaperPlaneTiltIcon, ShareNetworkIcon } from "phosphor-react-native";
import { Link } from "expo-router";

import Button from "@/components/ui/button";
import Header from "@/components/ui/header";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Row from "@/components/ui/row";
import Screen from "@/components/ui/screen";

import { useAboutScreen } from "../../hooks/use-about-screen";
import { ABOUT_COPY } from "../../utils/constants";
import AppMark from "../app-mark";
import DetailSection from "../detail-section";

const AboutView = () => {
  const screen = useAboutScreen();
  const { updates } = screen;

  return (
    <Screen header={<Header title={ABOUT_COPY.title} onBack={screen.back} />} testID="about-screen">
      <AppMark name={ABOUT_COPY.appName} testID="about-wordmark" />
      <DetailSection title={ABOUT_COPY.appTitle} items={screen.appRows} testID="about-app-rows" />
      <DetailSection
        title={ABOUT_COPY.updatesTitle}
        items={screen.updateRows}
        footnote={updates.enabled ? updates.statusText : undefined}
        testID="about-update-rows"
      />
      {updates.emergencyReason ? <Notice tone="warning" title={ABOUT_COPY.emergencyTitle} message={updates.emergencyReason} /> : null}
      {updates.enabled ? (
        <>
          {updates.checkError ? <Notice tone="danger" title={ABOUT_COPY.checkFailed} message={updates.checkError} /> : null}
          {updates.downloadError ? <Notice tone="danger" title={ABOUT_COPY.downloadFailed} message={updates.downloadError} /> : null}
          {updates.pending ? (
            <Button label={ABOUT_COPY.restartLabel} icon={ArrowClockwiseIcon} onPress={updates.restart} stretch testID="about-restart" />
          ) : (
            <Button
              label={ABOUT_COPY.checkLabel}
              icon={ArrowsClockwiseIcon}
              variant="secondary"
              loading={updates.busy}
              onPress={updates.check}
              stretch
              testID="about-check"
            />
          )}
        </>
      ) : (
        <Notice title={ABOUT_COPY.disabledTitle} message={ABOUT_COPY.disabledMessage} />
      )}
      <ListSection title={ABOUT_COPY.diagnosticsTitle} footnote={ABOUT_COPY.diagnosticsFootnote} testID="about-diagnostics">
        <Row
          title={ABOUT_COPY.logsSend}
          subtitle={screen.logs.sendSubtitle}
          icon={PaperPlaneTiltIcon}
          disabled={!screen.logs.canSend}
          loading={screen.logs.sending}
          onPress={() => screen.logs.send()}
          testID="about-send-logs"
        />
        <Row
          title={ABOUT_COPY.logsShare}
          subtitle={ABOUT_COPY.logsShareSubtitle}
          icon={ShareNetworkIcon}
          loading={screen.logs.sharing}
          onPress={() => screen.logs.share()}
          testID="about-share-logs"
        />
      </ListSection>
      <ListSection title={ABOUT_COPY.developerTitle} testID="about-developer">
        {screen.developer.map((link) => (
          <Link key={link.id} href={link.href} asChild>
            <Row title={link.label} value={link.value} icon={link.icon} chevron testID={`about-developer-${link.id}`} />
          </Link>
        ))}
      </ListSection>
    </Screen>
  );
};

export default AboutView;
