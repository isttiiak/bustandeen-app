import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

/** The height of the open keyboard, 0 when closed. A sheet is not moved up by it, so its field needs the room itself. */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const subs = [
      Keyboard.addListener('keyboardDidShow', (e) => setHeight(e.endCoordinates.height)),
      Keyboard.addListener('keyboardDidHide', () => setHeight(0)),
    ];
    return () => subs.forEach((s) => s.remove());
  }, []);
  return height;
}
