/**
 * Azure Blob Storage Integration Helper for Member 3
 * Handles uploading generated PDF invoices and shop media assets.
 */

export class AzureStorageService {
  private static containerName = process.env.AZURE_STORAGE_CONTAINER || 'invoices';

  private static async uploadToAzureBlob(
    blobName: string,
    buffer: Buffer,
    contentType: string
  ): Promise<string | null> {
    const accountName = process.env.AZURE_STORAGE_ACCOUNT;
    if (!accountName) {
      return null;
    }

    const azureStorage = eval("require")('@azure/storage-blob');
    const BlobServiceClient = azureStorage.BlobServiceClient;
    const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;

    const blobServiceClient: any = connectionString
      ? BlobServiceClient.fromConnectionString(connectionString)
      : new BlobServiceClient(`https://${accountName}.blob.core.windows.net`);

    const containerClient = blobServiceClient.getContainerClient(this.containerName);
    await containerClient.createIfNotExists({ access: 'blob' });

    const blockBlobClient = containerClient.getBlockBlobClient(blobName);
    await blockBlobClient.uploadData(buffer, {
      blobHTTPHeaders: { blobContentType: contentType },
    });

    return blockBlobClient.url;
  }

  /**
   * Uploads a PDF invoice buffer to Azure Blob Storage
   */
  static async uploadInvoicePdf(blobName: string, buffer: Buffer): Promise<string> {
    const accountName = process.env.AZURE_STORAGE_ACCOUNT;
    if (!accountName) {
      console.warn('[Azure Blob Storage] AZURE_STORAGE_ACCOUNT not set. Skipping blob upload.');
      return `https://storage.placeholder.local/${this.containerName}/${blobName}`;
    }

    try {
      const url = await this.uploadToAzureBlob(blobName, buffer, 'application/pdf');
      return url || `https://storage.placeholder.local/${this.containerName}/${blobName}`;
    } catch (error: any) {
      console.error('[Azure Blob Storage Upload Error]:', error.message);
      return `https://${accountName}.blob.core.windows.net/${this.containerName}/${blobName}`;
    }
  }

  /**
   * Uploads a tenant's payment QR image to Azure Blob Storage,
   * falling back to an inline data URI when Azure Storage is unconfigured in local/dev environments.
   */
  static async uploadPaymentQrImage(
    blobName: string,
    buffer: Buffer,
    contentType: string
  ): Promise<string> {
    const dataUriFallback = `data:${contentType};base64,${buffer.toString('base64')}`;
    const accountName = process.env.AZURE_STORAGE_ACCOUNT;
    const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;
    if (!accountName || !connectionString) {
      return dataUriFallback;
    }

    try {
      const url = await this.uploadToAzureBlob(blobName, buffer, contentType);
      return url || dataUriFallback;
    } catch (error: any) {
      console.error('[Azure Blob Storage QR Upload Error]:', error.message);
      return dataUriFallback;
    }
  }
}
