import { useId, useRef, useState } from 'react';
import { photoSrc, preparePhoto } from './photo.ts';
import { Button } from './ui/components/Button/Button';
import { announce } from './ui/lib/announce';
import { ErrorIcon } from './ui/lib/icons';

interface Props {
  /** The chosen photo, as a base64 JPEG. */
  value: string | undefined;
  onChange: (jpeg: string | undefined) => void;
  busy: boolean;
  onBusyChange: (busy: boolean) => void;
}

/** One optional image. The phone decides what the picker offers: on Kristopher's it opens saved photos, not the camera. */
export function PhotoField({ value, onChange, busy, onBusyChange }: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const addButton = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    onBusyChange(true);
    try {
      onChange(await preparePhoto(file));
      announce('Image added.');
    } catch {
      const message = "That file couldn't be read as an image. Try a JPEG or PNG.";
      setError(message);
      announce(message, 'assertive');
    } finally {
      onBusyChange(false);
    }
  }

  return (
    <fieldset className="ui-group" aria-describedby={`${id}-hint`}>
      <legend className="ui-group__legend">
        Image <span className="ui-field__mark">(optional)</span>
      </legend>
      <p id={`${id}-hint`} className="ui-field__hint">
        In this demo, only this browser can see it.
      </p>
      {error && (
        <p className="ui-field__error">
          <ErrorIcon size={18} />
          <span>{error}</span>
        </p>
      )}
      {value && <img className="photo" src={photoSrc(value)} alt="Chosen for this report" />}
      <div className="photo-actions" ref={addButton}>
        <Button loading={busy} onClick={() => input.current?.click()}>
          {value ? 'Change image' : 'Add image'}
        </Button>
        {value && (
          <Button
            variant="quiet"
            onClick={() => {
              onChange(undefined);
              announce('Image removed.');
              addButton.current?.querySelector('button')?.focus();
            }}
          >
            Remove image
          </Button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        aria-label="Image file"
        onChange={(e) => {
          void pick(e.target.files?.[0]);
          e.target.value = ''; // so picking the same file again still counts as a change
        }}
      />
    </fieldset>
  );
}
