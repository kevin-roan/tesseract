import Button from "@/components/ui/button";
import ListSection from "@/components/ui/list-section";
import Menu from "@/components/ui/menu";
import Notice from "@/components/ui/notice";
import SearchField from "@/components/ui/search-field";
import SecretForm from "@/features/settings/components/secret-form";

import type { ProviderModelsState } from "../../hooks/use-provider-models";
import { PROVIDER_COPY } from "../../utils/content";
import ModelRow from "./model-row";

const ProviderModels = (models: ProviderModelsState) => {
  const { draft, showAll } = models;
  return (
    <>
      {models.searchable ? <SearchField value={models.query} onChangeText={models.setQuery} placeholder={PROVIDER_COPY.modelsSearch} testID="provider-models-search" /> : null}
      <ListSection
        title={PROVIDER_COPY.modelsTitle}
        count={models.total}
        footnote={models.total > 0 ? PROVIDER_COPY.modelsFootnote : undefined}
        empty={models.total > 0 ? PROVIDER_COPY.modelsNoMatch : PROVIDER_COPY.modelsEmpty}
        testID="provider-models"
      >
        {models.items.map((model) => (
          <ModelRow key={model.id} model={model} disabled={models.pending} onMenu={models.openMenu} onFavorite={models.toggleFavorite} onHide={models.toggleHidden} />
        ))}
      </ListSection>
      {showAll ? <Button variant="secondary" size="sm" label={PROVIDER_COPY.modelsShowAll(showAll.count)} onPress={showAll.onPress} testID="provider-models-all" /> : null}
      <SecretForm
        secret={false}
        label={PROVIDER_COPY.modelAddLabel}
        placeholder={PROVIDER_COPY.modelAddPlaceholder}
        hint={PROVIDER_COPY.modelAddHint}
        value={draft.value}
        onChange={draft.onChange}
        saveLabel={PROVIDER_COPY.modelAdd}
        onSave={draft.add}
        saving={draft.adding}
        removeLabel={PROVIDER_COPY.modelRemove}
        testID="provider-model-add"
      />
      {draft.error ? <Notice tone="danger" message={draft.error} /> : null}
      <Menu {...models.menu} testID="provider-model-menu" />
    </>
  );
};

export default ProviderModels;
