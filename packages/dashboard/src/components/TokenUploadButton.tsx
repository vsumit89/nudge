import { Upload } from 'lucide-react';
import { Button, type ButtonProps } from '@/components/ui/button';

/** Opens the file picker, for one file or several. */
export function TokenUploadButton({
  onFiles,
  variant = 'outline',
}: {
  onFiles: (files: File[]) => void;
  variant?: ButtonProps['variant'];
}) {
  return (
    <Button variant={variant} size="sm" asChild>
      <label className="cursor-pointer focus-within:ring-[3px] focus-within:ring-ring">
        <Upload className="h-4 w-4" aria-hidden="true" />
        Upload files
        <input
          type="file"
          multiple
          accept=".json,.css,application/json,text/css"
          className="sr-only"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = ''; // so the same files can be picked again
            if (files.length) onFiles(files);
          }}
        />
      </label>
    </Button>
  );
}
