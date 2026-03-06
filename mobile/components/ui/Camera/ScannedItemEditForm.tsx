// mobile/components/ui/Camera/ScannedItemEditForm.tsx
// Thin wrapper around ItemForm for scan-edit mode (editing a scanned item before adding to list).
import ItemForm from "@/components/ItemForm";
import type { ScannedProduct } from "./ScannedItemsList";

type ScannedItemEditFormProps = {
  item: ScannedProduct;
  onSave: (updated: ScannedProduct) => void;
  onCancel: () => void;
};

export default function ScannedItemEditForm({
  item,
  onSave,
  onCancel,
}: ScannedItemEditFormProps) {
  return (
    <ItemForm
      mode="scan-edit"
      item={item}
      onSave={onSave}
      onCancel={onCancel}
    />
  );
}
