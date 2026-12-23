import { Box, LinearProgress, Typography } from "@mui/material";
import { LAYER_ORDER } from "./LayerOrder";

/** Shown over the scene while the next scene's required resources download: by bytes when the total is known. */
export default function LoadingBar({ progress }: { progress: number | undefined }) {
  const determinate = progress !== undefined;
  return (
    <Box
      className="loadingBar"
      sx={{
        position: "absolute",
        inset: 0,
        zIndex: LAYER_ORDER.loading,
        display: "grid",
        placeContent: "center",
        pointerEvents: "none",
      }}
    >
      <Box sx={{ width: "min(60vw, 480px)", p: 2, borderRadius: 1, bgcolor: "rgba(255, 255, 255, 0.85)" }}>
        <Typography id="loading-bar-label" variant="body1" gutterBottom>
          Loading…
        </Typography>
        <LinearProgress
          aria-labelledby="loading-bar-label"
          variant={determinate ? "determinate" : "indeterminate"}
          value={determinate ? Math.round(progress * 100) : undefined}
        />
      </Box>
    </Box>
  );
}
