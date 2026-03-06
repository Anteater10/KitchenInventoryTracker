// mobile/components/EditItemForm.tsx
// Thin wrapper around ItemForm for edit mode. Kept for backward compatibility.
import ItemForm from "./ItemForm";
import type { Item, ItemPayload } from "@/types/item";

type EditItemFormProps = {
  item: Item;
  onSubmit: (payload: ItemPayload) => void;
  onCancel: () => void;
};

export default function EditItemForm({ item, onSubmit, onCancel }: EditItemFormProps) {
  return <ItemForm mode="edit" item={item} onSubmit={onSubmit} onCancel={onCancel} />;
}
