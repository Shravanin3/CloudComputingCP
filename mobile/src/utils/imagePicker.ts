import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

export interface PickedQrImage {
  dataUri: string;
  fileName: string;
}

const MAX_DIMENSION = 800;

async function readWebFileAsDataUri(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected image file'));
    reader.onload = () => {
      const rawResult = reader.result as string;
      if (!rawResult) {
        reject(new Error('Empty image file'));
        return;
      }

      // Downscale oversized images on a canvas so uploads stay lightweight and QR modules stay crisp
      const img = new window.Image();
      img.onload = () => {
        const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
        if (scale >= 1 && rawResult.length < 1_500_000) {
          resolve(rawResult);
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawResult);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => resolve(rawResult);
      img.src = rawResult;
    };
    reader.readAsDataURL(file);
  });
}

async function pickWebQrImage(): Promise<PickedQrImage | null> {
  if (typeof document === 'undefined') {
    throw new Error('File picker is unavailable in this environment');
  }

  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,image/jpeg,image/webp';
    input.style.display = 'none';

    let settled = false;
    const cleanup = () => {
      if (input.parentNode) {
        input.parentNode.removeChild(input);
      }
    };

    input.onchange = async () => {
      settled = true;
      const file = input.files?.[0];
      cleanup();
      if (!file) {
        resolve(null);
        return;
      }

      const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
      if (file.type && !validTypes.includes(file.type)) {
        reject(new Error('Please select a PNG, JPEG, or WEBP image'));
        return;
      }

      try {
        const dataUri = await readWebFileAsDataUri(file);
        resolve({ dataUri, fileName: file.name || 'shop-qr.png' });
      } catch (err) {
        reject(err);
      }
    };

    // Handle cancel on desktop browsers
    const onFocus = () => {
      setTimeout(() => {
        if (!settled && (!input.files || input.files.length === 0)) {
          window.removeEventListener('focus', onFocus);
          cleanup();
          resolve(null);
        }
      }, 400);
    };

    window.addEventListener('focus', onFocus, { once: true });
    document.body.appendChild(input);
    input.click();
  });
}

export async function pickQrImageAsDataUri(): Promise<PickedQrImage | null> {
  if (Platform.OS === 'web') {
    return pickWebQrImage();
  }

  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Gallery permission is required to upload a QR code image');
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.85,
    base64: true,
  });

  if (result.canceled || !result.assets?.length) {
    return null;
  }

  const asset = result.assets[0];
  if (!asset.base64) {
    throw new Error('Could not read base64 data from the selected image');
  }

  const mimeType =
    asset.mimeType && /^image\/(png|jpeg|jpg|webp)$/.test(asset.mimeType)
      ? asset.mimeType
      : 'image/jpeg';

  return {
    dataUri: `data:${mimeType};base64,${asset.base64}`,
    fileName: asset.fileName || 'shop-qr.jpg',
  };
}
