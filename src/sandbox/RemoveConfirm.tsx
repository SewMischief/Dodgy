import { Confirm } from '../components/Sheet';
import { removeWords } from './removeWords';

/** "Are you sure" before a field is deleted, or an example starts over: the same from the shelf and from Build. */
export default function RemoveConfirm({ name, example, onOk, onClose }: { name: string; example: boolean; onOk: () => void; onClose: () => void }) {
  const w = removeWords(name, example);
  return <Confirm title={w.title} message={w.message} okLabel={w.ok} danger onOk={onOk} onClose={onClose} />;
}
