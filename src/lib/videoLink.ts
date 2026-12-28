/** Link auf eine Videodatei: wird im Chat als Player gezeigt statt nur als Link. */
export const isVideoUrl = (url?: string) => !!url && /^https?:\/\/[^?#]+\.(mp4|m4v|webm)(?:[?#]|$)/i.test(url);
