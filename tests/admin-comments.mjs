import assert from 'node:assert/strict'
import { Bytes, collection, doc, getDocFromServer, getDocsFromServer, setDoc } from 'firebase/firestore'
import { acceptInvitation, manageMember, offerSeat, readInvitation } from '../src/groupData.ts'
import { clearFormerClaim, commentOnGift, createGift, giftFields, reserveGift, removeGift } from '../src/giftData.ts'

export async function testAdminAndComments({ groupId, otherId, owner, first, second, stranger }) {
  const denied = { code: 'permission-denied' }
  const root = who => doc(who.db, 'groups', groupId)
  const group = async who => ({ ...(await getDocFromServer(root(who))).data(), id: groupId })
  const picture = Bytes.fromUint8Array(new Uint8Array([255, 216, 255, 217]))
  const shown = who => doc(root(who), 'portraits', first.uid)
  const fields = giftFields('Testönskning', '', '', '')
  const comments = (who, a, g = groupId) => collection(who.db, 'groups', g, 'giftLists', a.recipient, a.kind, a.id, 'comments')
  const wish = { recipient: owner.uid, kind: 'wishes', id: await createGift(owner.db, groupId, owner.uid, 'wishes', owner.uid, fields) }
  const idea = { recipient: owner.uid, kind: 'ideas', id: await createGift(first.db, groupId, owner.uid, 'ideas', first.uid, fields) }
  for (const item of [wish, idea]) {
    await commentOnGift(first.db, groupId, item, first.uid, 'Ska jag slå till?')
    const [posted] = (await getDocsFromServer(comments(second, item))).docs
    assert.equal(posted.get('author'), first.uid)
    for (const who of [owner, stranger]) {
      await assert.rejects(getDocsFromServer(comments(who, item)), denied)
      await assert.rejects(getDocFromServer(doc(comments(who, item), posted.id)), denied)
      await assert.rejects(commentOnGift(who.db, groupId, item, who.uid, 'Svar'), denied)
    }
    await assert.rejects(commentOnGift(second.db, groupId, item, first.uid, 'Svar'), denied)
    await assert.rejects(getDocsFromServer(comments(stranger, item, otherId)), denied)
  }
  await removeGift(first.db, idea)
  await assert.rejects(getDocsFromServer(comments(second, idea)), denied)
  await reserveGift(first.db, groupId, first.uid, wish)
  const claim = doc(root(second), 'giftLists', wish.recipient, wish.kind, wish.id)
  const expected = (await getDocFromServer(claim)).data()
  await assert.rejects(clearFormerClaim(second.db, groupId, wish, expected), denied)
  await assert.rejects(manageMember(second.db, groupId, first.uid, { name: 'Test' }), denied)
  await assert.rejects(manageMember(second.db, groupId, first.uid, { remove: true }), denied)
  await assert.rejects(manageMember(owner.db, groupId, owner.uid, { remove: true }), /Gruppägaren/)
  await manageMember(owner.db, groupId, first.uid, { name: 'Nytt namn' })
  assert.equal((await group(second)).members[first.uid].name, 'Nytt namn')
  await setDoc(shown(owner), { image: picture })
  assert.ok((await getDocFromServer(shown(first))).get('image').isEqual(picture))
  await assert.rejects(setDoc(shown(second), { image: picture }), denied)
  await manageMember(owner.db, groupId, first.uid, { remove: true })
  assert.equal((await group(second)).members[first.uid], undefined)
  assert.equal((await getDocFromServer(shown(owner))).exists(), false)
  await assert.rejects(group(first), denied)
  await assert.rejects(getDocsFromServer(comments(first, wish)), denied)
  await assert.rejects(commentOnGift(first.db, groupId, wish, first.uid, 'Ny text'), denied)
  await assert.rejects(clearFormerClaim(owner.db, groupId, wish, expected), denied)
  await clearFormerClaim(second.db, groupId, wish, expected)
  assert.equal((await getDocFromServer(claim)).exists(), false)
  await reserveGift(second.db, groupId, second.uid, wish)
  await offerSeat(owner.db, await group(owner), first.email, owner.email, 'Välkommen tillbaka')
  const seat = (await getDocsFromServer(collection(root(owner), 'seats'))).docs.find(d => d.get('email') === first.email)
  const link = { groupId, token: seat.get('token') }
  await acceptInvitation(first.db, link, await readInvitation(first.db, link), first.uid, 'Välkommen tillbaka')
  assert.equal((await group(first)).members[first.uid].name, 'Välkommen tillbaka')
  console.log('Godkänt: ägarens verktyg, återinbjudan, frigjord paxning och privata kommentarstrådar.')
}
