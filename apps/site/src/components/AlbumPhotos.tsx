import { useEffect } from "react";
import type { Album, Photo } from "@folio/shared";
import PhotoStack from "./PhotoStack";
import "../styles/albums.css";

type Props = { albums: Album[]; photos: Photo[]; limit?: number; mediaUrl?: (file: string) => string };

export default function AlbumPhotos({ albums, photos, limit, mediaUrl }: Props) {
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("album");
    if (requested && albums.some(album => album.id === requested)) {
      document.getElementById("album-" + requested)?.scrollIntoView({ block: "center" });
    }
  }, [albums]);
  if (albums.length === 0) return <p className="empty-state">暂无公开相册。</p>;
  return <div className="album-collection">
    {albums.map(album => {
      const albumPhotos = photos.filter(photo => photo.albumId === album.id);
      return <section className="album-deck" id={"album-" + album.id} key={album.id}
        data-album-id={album.id} aria-labelledby={"album-title-" + album.id}>
        <PhotoStack albumId={album.id} albumName={album.name} photos={albumPhotos}
          coverPhotoId={album.coverPhotoId} limit={limit} config={album.cardSwap} mediaUrl={mediaUrl}/>
        <div className="album-meta">
          <h2 className="album-name" id={"album-title-" + album.id}>{album.name}</h2>
          <span className="album-count">{albumPhotos.length} 张</span>
        </div>
      </section>;
    })}
  </div>;
}
