/** What a photo is about. All null means the game itself. */
export type PhotoOwner = {
  personId: string | null;
  placeId: string | null;
  entryId: string | null;
  /** It shows what the buttons do. Every playthrough of the game has the same ones. */
  isControls?: boolean;
};

export type GamePhoto = PhotoOwner & {
  id: string;
  gameId: string;
  /** Parts the player hid, which the rest leaves out. */
  hidden: string[];
  pictureId: string;
  /** What it shows, in the player's words. Read out in place of the picture. */
  description: string | null;
  createdAt: string;
};

export const wholeGame: PhotoOwner = { personId: null, placeId: null, entryId: null };

export const aboutControls: PhotoOwner = { ...wholeGame, isControls: true };

/**
 * The photos that belong to one owner: a person, a place, a note, the controls or the game itself.
 * Everything has to fit, so a photo of a person isn't in the game's own album too.
 */
export const photosAbout = (photos: GamePhoto[], { personId, placeId, entryId, isControls }: PhotoOwner) =>
  photos.filter(
    (photo) =>
      photo.personId === personId &&
      photo.placeId === placeId &&
      photo.entryId === entryId &&
      Boolean(photo.isControls) === Boolean(isControls),
  );

/** A picture that is in use somewhere, for the page about room. */
export type StoredPicture = {
  id: string;
  bytes: number;
  gameId: string;
  /** What it is for. Only a photo can be deleted from a list. */
  use: 'photo' | 'portrait' | 'cover' | 'banner' | 'spine' | 'map';
  photoId: string | null;
  mapId: string | null;
  personId: string | null;
  title: string;
  about: string;
  isHidden: boolean;
  /** From a playthrough that isn't the current one, so nothing about it shows. */
  inOtherRun: boolean;
};

export const describeSize = (bytes: number) =>
  bytes < 100_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`;
