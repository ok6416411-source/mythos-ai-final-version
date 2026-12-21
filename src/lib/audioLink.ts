/** Link auf eine Audiodatei, z. B. von Fish Audio: wird im Chat als Player gezeigt statt nur als Link. */
export const isAudioUrl = (url?: string) => !!url && /^https:\/\/[^?#]+\.(mp3|wav|m4a|aac|ogg|opus|flac)(?:[?#]|$)/i.test(url);
