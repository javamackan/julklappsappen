import { useState, type FormEvent } from 'react'
import { doc, writeBatch, type Bytes, type Firestore } from 'firebase/firestore'
import { Avatar, PortraitEditor } from './Portraits'
import { InviteProblem, manageMember, type FamilyGroup } from './groupData'
import { actionError } from './GiftEditor'

type Props = { db: Firestore; group: FamilyGroup }

function MemberSettings({ db, group, target }: Props & { target: string }) {
  const current = group.members[target].name
  const [name, setName] = useState(current)
  const [editingPortrait, setEditingPortrait] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  async function save(action: () => Promise<void>, message: string) {
    if (busy) return
    setBusy(true)
    setFeedback('')
    try { await action(); setFeedback(message) }
    catch (err) { setFeedback(err instanceof InviteProblem ? err.message : actionError(err)) }
    finally { setBusy(false) }
  }
  function rename(event: FormEvent) {
    event.preventDefault()
    void save(() => manageMember(db, group.id, target, { name }), 'Visningsnamnet är sparat.')
  }
  async function portrait(image?: Bytes) {
    const batch = writeBatch(db)
    const ref = doc(db, 'groups', group.id, 'portraits', target)
    if (image) batch.set(ref, { image })
    else batch.delete(ref)
    batch.delete(doc(db, 'groups', group.id, 'portraitSuggestions', target))
    await batch.commit()
    setEditingPortrait(false)
    setFeedback(image ? 'Porträttet är sparat.' : 'Pepparkakan är vald.')
  }
  return <div className="member-settings">
    <form onSubmit={rename}><label>Visningsnamn<input required maxLength={50} value={name} onChange={e => setName(e.target.value)} /></label>
      <button disabled={busy || !name.trim() || name.trim() === current}>Spara namn</button></form>
    {editingPortrait ? <PortraitEditor name={current} label="Spara porträtt" close={() => setEditingPortrait(false)} onSave={portrait} />
      : <div className="button-row"><button className="link" disabled={busy} onClick={() => setEditingPortrait(true)}>Byt porträtt</button>
        <button className="link" disabled={busy} onClick={() => void save(() => portrait(), 'Pepparkakan är vald.')}>Använd pepparkakan</button></div>}
    {target !== group.ownerUid && (confirming ? <div className="confirm-box">
      <p>Ta bort {current} från {group.name}? Platsen blir ledig direkt. Personen kan gå med igen via en ny inbjudan med samma konto.</p>
      <div className="button-row"><button disabled={busy} onClick={() => void save(() => manageMember(db, group.id, target, { remove: true }), '')}>Ja, ta bort från gruppen</button>
        <button className="link" disabled={busy} onClick={() => setConfirming(false)}>Avbryt</button></div>
    </div> : <button className="link danger" disabled={busy} onClick={() => setConfirming(true)}>Ta bort från gruppen</button>)}
    {feedback && <p className="notice" role="status">{feedback}</p>}
  </div>
}

export function GroupAdmin({ db, group }: Props) {
  const [selected, setSelected] = useState('')
  return <section className="admin-members"><h2>Administrera medlemmar</h2>
    <ul className="member-list">{group.memberUids.map(target => <li key={target}>
      <button className="admin-person" aria-expanded={selected === target} onClick={() => setSelected(selected === target ? '' : target)}>
        <Avatar uid={target} /><span>{group.members[target].name}{target === group.ownerUid && <small> · gruppägare</small>}</span>
        <span aria-hidden="true">{selected === target ? '−' : '+'}</span></button>
      {selected === target && <MemberSettings {...{ db, group, target }} />}
    </li>)}</ul>
  </section>
}
