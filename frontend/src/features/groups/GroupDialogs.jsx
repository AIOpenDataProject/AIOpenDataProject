import CodeSheet from './CodeSheet.jsx';
import GroupDetail from './GroupDetail.jsx';
import GroupForm from './GroupForm.jsx';

export default function GroupDialogs({ model, toast, suspended, onOpenPlace, onShowMap }) {
  if (suspended) return null;
  const { open, form, codeOpen, groups, me, now, places, sportName, codeOk, actions } = model;
  return <>
    {open && !form && !codeOpen && <GroupDetail key={open.id}
      g={open} me={me} now={now} items={places} sportName={sportName} codeOk={codeOk[open.id]} actions={actions} toast={toast} profile={model.profile} busy={model.busy}
      onClose={model.closeDetail} onOpenPlace={onOpenPlace} onShowMap={onShowMap}
    />}
    {form && <GroupForm key={form.id || 'new'} initial={form} items={places} sportName={sportName} groups={groups} hostName={model.hostName}
      onSave={model.save} onClose={model.closeForm}
    />}
    {codeOpen && <CodeSheet onLookup={model.lookupCode} onClose={model.closeCode} onFound={model.foundCode} />}
  </>;
}
