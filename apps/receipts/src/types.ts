import type { S3 } from "aws-sdk";

import { ThumbnailSize, type TThumbnailTypes } from "@core/center-sdk";

/**
 * Image filenames contain this character sequence as a way to mark them as map screenshots.
 */
export const MAPSCREENSHOT_FEATURE = "map-screenshot";

/**
 * Image filenames contain this character sequence as a way to mark them as smart receipts.
 */
export const SMART_RECEIPT_FEATURE = "smart-receipt";

export type GetThumbnailUrisType = {
  expenses: {
    expenseID: string;
    getMapScreenshot: boolean;
    userID: string;
    /** When true, thumbnails will be returned as data URIs with the thumbnail itself encoded as base64 */
    getThumbnailAsData?: boolean;
  }[];
};

export type PostSwapRequestBodyType = {
  contentType: string;
  inputPath: string;
  targetPath: string;
};

export type MoveAllToBinRequestType = {
  expenseID: string;
  orgID: string;
  userID: string;
};

export type IImageInfo = {
  fileID: string;
  URI?: string;
  hdResThumbURI?: string;
  lowResThumbURI?: string;
  medResThumbURI?: string;
  metadata?: S3.Metadata;
  type?: string;
  uploadDate?: Date;
};

export type TThumbnailParameters = {
  key: keyof NonNullable<Pick<IImageInfo, "hdResThumbURI" | "lowResThumbURI" | "medResThumbURI">>;
  size: number;
};

export const ThumbnailSizeDetails: Record<TThumbnailTypes, TThumbnailParameters> = {
  low: { key: "lowResThumbURI", size: ThumbnailSize.low },
  med: { key: "medResThumbURI", size: ThumbnailSize.med },
  hd: { key: "hdResThumbURI", size: ThumbnailSize.hd },
} as const;

export type MultiEntityUserOrgs = {
  orgID: string;
  orgName: string;
  userID: string;
};
