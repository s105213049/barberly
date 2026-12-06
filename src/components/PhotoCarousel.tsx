import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Scissors, ZoomIn } from "lucide-react";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from "@/components/ui/carousel";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { photoUrl, type BarberPhoto } from "@/lib/shop";

/** Product-page style gallery: main image, prev/next, thumbnails, click to zoom. */
export function PhotoCarousel({ photos, name }: { photos: BarberPhoto[]; name: string }) {
  const [api, setApi] = useState<CarouselApi>();
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState<BarberPhoto | null>(null);

  useEffect(() => {
    if (!api) return;
    const update = () => setIndex(api.selectedScrollSnap());
    update();
    api.on("select", update);
    api.on("reInit", update);
    return () => {
      api.off("select", update);
      api.off("reInit", update);
    };
  }, [api]);

  if (photos.length === 0) {
    return (
      <div className="gallery-empty">
        <Scissors size={40} strokeWidth={1.2} />
        <span>No hairstyle photos yet</span>
      </div>
    );
  }

  return (
    <div className="gallery">
      <div className="gallery-main">
        <Carousel setApi={setApi} opts={{ loop: photos.length > 1 }}>
          <CarouselContent>
            {photos.map((photo, i) => (
              <CarouselItem key={photo.id}>
                <button
                  type="button"
                  className="gallery-slide"
                  onClick={() => setZoom(photo)}
                  aria-label={`Zoom photo ${i + 1} of ${photos.length}`}
                >
                  <img
                    src={photoUrl(photo.storage_path)}
                    alt={photo.caption ?? `Hairstyle by ${name}`}
                    loading={i === 0 ? "eager" : "lazy"}
                  />
                  <span className="gallery-zoom">
                    <ZoomIn size={14} />
                  </span>
                </button>
              </CarouselItem>
            ))}
          </CarouselContent>
        </Carousel>
        {photos.length > 1 && (
          <>
            <button
              type="button"
              className="gallery-arrow gallery-prev"
              onClick={() => api?.scrollPrev()}
              aria-label="Previous photo"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              className="gallery-arrow gallery-next"
              onClick={() => api?.scrollNext()}
              aria-label="Next photo"
            >
              <ChevronRight size={18} />
            </button>
            <span className="gallery-count">
              {index + 1} / {photos.length}
            </span>
          </>
        )}
      </div>
      {photos[index]?.caption && <p className="gallery-caption">{photos[index]!.caption}</p>}
      {photos.length > 1 && (
        <div className="gallery-thumbs" role="tablist" aria-label="Photos">
          {photos.map((photo, i) => (
            <button
              key={photo.id}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`Show photo ${i + 1}`}
              className={i === index ? "is-active" : undefined}
              onClick={() => api?.scrollTo(i)}
            >
              <img src={photoUrl(photo.storage_path)} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
      <Dialog open={zoom !== null} onOpenChange={(open) => !open && setZoom(null)}>
        <DialogContent className="gallery-lightbox">
          <DialogTitle className="sr-only">{zoom?.caption ?? `Hairstyle by ${name}`}</DialogTitle>
          {zoom && (
            <img src={photoUrl(zoom.storage_path)} alt={zoom.caption ?? `Hairstyle by ${name}`} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
