/** What a photo is about. All null means the game itself. */
export type PhotoOwner = { personId: string | null; placeId: string | null; entryId: string | null };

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

export const photosAbout = (photos: GamePhoto[], { personId, placeId, entryId }: PhotoOwner) =>
  photos.filter(
    (photo) => photo.personId === personId && photo.placeId === placeId && photo.entryId === entryId,
  );
