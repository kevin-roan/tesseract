import { FolderOpenIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import Header from "@/components/ui/header";
import PillTabs from "@/components/ui/pill-tabs";
import Screen from "@/components/ui/screen";

import { useFolderBrowser } from "../../hooks/use-folder-browser";
import type { NewProjectState } from "../../hooks/use-new-project";
import { NEW_PROJECT_COPY } from "../../utils/new-project";
import FolderBrowser from "../folder-browser";

export type NewProjectFolderProps = {
  project: NewProjectState;
};

const NewProjectFolder = ({ project }: NewProjectFolderProps) => {
  const browser = useFolderBrowser();

  return (
    <Screen
      header={<Header title={NEW_PROJECT_COPY.title} onBack={project.nav.back} />}
      footer={
        <Button
          label={browser.chooseLabel}
          icon={FolderOpenIcon}
          onPress={browser.choose}
          disabled={!browser.choosable}
          loading={browser.choosing}
          stretch
          testID="folder-choose"
        />
      }
    >
      <PillTabs options={project.modes} value={project.mode} onChange={project.selectMode} testID="new-project-mode" />
      <FolderBrowser browser={browser} />
    </Screen>
  );
};

export default NewProjectFolder;
