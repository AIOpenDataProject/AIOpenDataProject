import CodeSheet from './CodeSheet.jsx';
import GroupDetail from './GroupDetail.jsx';
import GroupForm from './GroupForm.jsx';

export default function GroupDialogs({ model, toast, suspended, onOpenPlace, onShowMap, onShowPoint }) {
  if (suspended) return null;
  const { open, form, codeOpen, groups, me, now, places, sportName, codeOk, actions } = model;
  return <>
    {open && !form && !codeOpen && <GroupDetail key={open.id}
      g={open} me={me} now={now} items={places} sportName={sportName} codeOk={codeOk[open.id]} actions={actions} toast={toast} profile={model.profile} busy={model.busy} activity={model.activity}
      onClose={model.closeDetail} onOpenPlace={onOpenPlace} onShowMap={onShowMap} onShowPoint={onShowPoint}
    />}
    {form && <GroupForm key={form.id || 'new'} initial={form} items={places} sportName={sportName} groups={groups} hostName={model.hostName} local={model.local}
      onSave={model.save} onClose={model.closeForm} onPickMap={model.startMapPick}
    />}
    {codeOpen && <CodeSheet onLookup={model.lookupCode} onClose={model.closeCode} onFound={model.foundCode} />}
  </>;
}
