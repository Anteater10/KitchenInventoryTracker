// mobile/components/AddItemForm.tsx
// Thin wrapper around ItemForm for add mode. Kept for backward compatibility.
import ItemForm from "./ItemForm";
import type { Item } from "@/types/item";
import type { ScannedProduct } from "./ui/Camera/ScannedItemsList";

type AddItemFormProps = {
  householdId: string;
  onItemAdded?: (item: Item) => void;
  onCancel?: () => void;
  prefillData?: ScannedProduct | null;
  onPrefillConsumed?: () => void;
};

export default function AddItemForm({
  householdId,
  onItemAdded,
  onCancel,
  prefillData,
  onPrefillConsumed,
}: AddItemFormProps) {
  return (
    <ItemForm
      mode="add"
      householdId={householdId}
      onItemAdded={onItemAdded}
      onCancel={onCancel}
      prefillData={prefillData}
      onPrefillConsumed={onPrefillConsumed}
    />
  );
}
