import { ActionButton } from "../../../../components/ActionButton";
import { EntryRow, PreferenceRow, SettingsGroup } from "../../../../components/PreferenceRows";
import { SearchField } from "../../../../components/SearchField";
import { Text } from "../../../../components/Text";
import type { ProviderGroupProps } from "../editor/types";
import { MODEL_LABELS as L } from "../labels";
import { countLabel } from "./model";
import { ModelRow } from "./ModelRow";
import { useModelsGroup } from "./use-models-group";
import styles from "./Models.module.css";

export function ModelsGroup({ provider, editor }: ProviderGroupProps) {
  const models = useModelsGroup({ provider, editor });
  const { custom, matches } = models;
  const last = provider.models.length - 1;
  return (
    <SettingsGroup
      title={L.title}
      description={provider.models.length > 0 ? countLabel(provider.models) : L.empty}
      content={
        provider.models.length > 0 ? (
          <div className={styles.toolbar}>
            {models.filterable ? <SearchField className={styles.filter} value={models.query} placeholder={L.filter} onChange={models.setQuery} /> : null}
            <ActionButton
              variant="flat"
              label={models.filtering ? L.showMatches : L.showAll}
              disabled={matches.every((model) => !model.hidden)}
              onClick={() => models.hideMatches(false)}
            />
            <ActionButton
              variant="flat"
              label={models.filtering ? L.hideMatches : L.hideAll}
              disabled={matches.every((model) => model.hidden)}
              onClick={() => models.hideMatches(true)}
            />
          </div>
        ) : null
      }
    >
      {matches.length > 0 ? (
        <ul ref={models.listRef} aria-label={L.title} className={styles.list}>
          {models.shown.map((model) => {
            const index = provider.models.indexOf(model);
            return (
              <ModelRow
                key={model.id}
                model={model}
                canMoveUp={!models.filtering && index > 0}
                canMoveDown={!models.filtering && index < last}
                onFavorite={() => models.favorite(model)}
                onToggleHidden={() => models.toggleHidden(model)}
                onMove={(step) => models.move(model, step)}
                onRemove={() => models.remove(model)}
              />
            );
          })}
        </ul>
      ) : null}
      {models.filtering && matches.length === 0 ? <PreferenceRow title={L.noMatches} disabled /> : null}
      {models.rest > 0 ? (
        <div className={styles.more}>
          <ActionButton variant="flat" label={L.more(models.rest)} onClick={models.showMore} />
        </div>
      ) : null}
      <EntryRow
        title={L.addTitle}
        subtitle={L.addHint}
        mono
        placeholder={provider.agent === "opencode" ? L.opencodePlaceholder : L.addPlaceholder}
        value={custom.value}
        error={custom.error !== null}
        onChange={custom.change}
        onActivate={custom.add}
        trailing={<ActionButton variant="flat" size="sm" label={L.add} disabled={!custom.canAdd} onClick={custom.add} />}
      />
      {custom.error ? (
        <div role="alert" className={styles.error}>
          <Text variant="caption" color="danger">
            {custom.error}
          </Text>
        </div>
      ) : null}
    </SettingsGroup>
  );
}
