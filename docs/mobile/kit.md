# Mobile UI kit

`apps/mobile/src/components/ui/<name>/index.tsx`, default exports. Screens use this kit, not `src/components/*` (except
`markdown`, `log-view`, `web-surface`). Colors, spacing and type come from `useAppTheme()`; build styles with
`useThemeStyles(createStyles)` (`@/hooks/use-theme-styles`). Labels and other strings live in `utils/content.ts`, logic in hooks.

Motion: `motionTiming(Durations.fast)` (`@/lib/motion`) with `Durations` `fastest` 80, `fast` 120, `normal` 180, `slow` 240.
Tones: `neutral | info | success | warning | danger` (`@/lib/tone`). Icons: phosphor, regular weight, named imports.

| Component | Props |
|---|---|
| `screen` | `header, footer, scroll=true, padded=scroll, refreshing, onRefresh, avoidKeyboard=(has footer)`; `scroll={false}` for a list or terminal |
| `header` | `title, subtitle, tone, live, onBack, actions: HeaderAction[]`; `children` replaces the titles. `HeaderAction {id, icon, label, onPress, badge, disabled, loading, active}` |
| `machine-switcher` | `name, tone, statusLabel, live, badge, onPress`; `MachineSheet {visible, machines, onSelect, onAdd, onMore, onClose, onDismissed}` |
| `tab-bar` | `items: {key, label, icon, focused, badge, onPress}[]` |
| `text` | RN `Text` + `variant` (`body`, `bodyStrong`, `bodySmall`, `label`, `caption`, `overline`, `h1`–`h4`, `code`, …), `color`, `tabular` |
| `pressable` | RN `Pressable` + `feedback: fade \| control \| card \| none`, `haptic: HapticFeedback \| false` (default off) |
| `button` | `label, onPress, variant: primary \| secondary \| ghost \| danger, size: sm \| md \| lg, icon, loading, disabled, stretch` |
| `icon-button` | `icon, label, onPress, variant: ghost \| filled \| accent, color, active, badge, disabled, loading, compact` |
| `row` | `title, subtitle, meta, icon \| leading, value, trailing, chevron, checked, selected, destructive, disabled, loading, wash, titleLines, subtitleLines, monoSubtitle, onPress, onLongPress`; `SwitchRow {title, subtitle, icon, value, onValueChange, disabled}`. Put a second button beside the row, not in `trailing` |
| `list-section` | `title, count, actionLabel, onAction, footnote, loading, empty (string or node), variant: card \| plain`; rows as children get dividers |
| `card` | `onPress, onLongPress, accessibilityLabel, wash, padded, style` |
| `pill-tabs` | `options: {value, label, count}[], value, onChange` |
| `chip` | `label, icon, tone, selected, onPress, onRemove, removeLabel, disabled` |
| `status-dot` | `tone, live, size: sm \| md, label` |
| `badge` | `label, tone, icon` |
| `text-field` | RN `TextInput` props + `label, hint, error, secret, mono, leading, trailing, ref` |
| `search-field` | `value, onChangeText, placeholder, autoFocus` |
| `sheet` | `visible, onClose, onDismissed, title, footer, scroll=true, flush, avoidKeyboard`; open pickers or another sheet from `onDismissed` |
| `menu` | `visible, items: {id, label, detail, icon, selected, destructive, disabled, onPress}[], onSelect, onClose, onDismissed, title, footnote`; an item's `onPress` runs after the sheet is gone |
| `confirm` | `visible, title, message, confirmLabel, destructive, loading, error, onConfirm, onCancel`; for a plain yes/no use `confirm()` from `@/lib/confirm` |
| `empty-state` | `title, message, icon, actionLabel, onAction, loading, compact` |
| `notice` | `message, title, tone, icon, actionLabel, onAction, onDismiss` |
| `skeleton` | `width, height, round`; `SkeletonRows {count}` |
| `spinner` | `size: small \| large, color, label` |
| `progress` | `value` (0–1)`, label, detail, tone` |
| `composer` | `value, onChangeText, placeholder, onSend, canSend, sending, onMic, micDisabled, onStop, onAttach, attachDisabled, tools, accessory, replacement, maxLength, inputRef, onFocus, onBlur` |
| `avatar` | `name, photo, size` |
| `project-mark` | `icon, tint, size`; tints from `useProjectTints()`, row washes from `tintWash(tint, theme.mode)` |
| `code-block` | `code, language, copyable, wrap` |
| `toast` | `showToast({message, tone, actionLabel, onAction})`; the host is in the root layout |

Connected pieces: `features/machines/components/machine-header` (`actions`, on every tab) and `machine-notices`
(`{...useSandboxProblems(error)} onPair onRetry`).

## Example

```tsx
const ThingsView = () => {
  const things = useThingsScreen();
  return (
    <Screen
      header={<Header title={THINGS_COPY.title} subtitle={things.project} onBack={things.back} actions={things.actions} />}
      refreshing={things.refreshing}
      onRefresh={things.refresh}
    >
      {things.error ? <Notice tone="danger" message={things.error} actionLabel={THINGS_COPY.retry} onAction={things.retry} /> : null}
      <ListSection title={THINGS_COPY.recent} loading={things.loading} empty={THINGS_COPY.empty}>
        {things.items.map((item) => (
          <Row key={item.id} title={item.name} meta={item.age} chevron onPress={() => things.open(item.id)} />
        ))}
      </ListSection>
    </Screen>
  );
};
```
