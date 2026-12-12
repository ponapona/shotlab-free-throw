// Generated from config/defaults.json. Run npm run config after editing.
export const SETTINGS = {
  "app_version": "0.6.0",
  "schema_version": "shotlab/1.0",
  "model": {
    "name": "MediaPipe Pose Landmarker Heavy float16",
    "url": "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task",
    "sha256": "64437af838a65d18e5ba7a0d39b465540069bc8aae8308de3e318aad31fcbc7b",
    "sdk_web": "1.1.1"
  },
  "sampling": {
    "browser_fps": 30,
    "choices": [
      15,
      30
    ],
    "crop_height_px": 512,
    "num_poses": 1
  },
  "confidence": {
    "detection": 0.45,
    "presence": 0.45,
    "tracking": 0.5,
    "landmark": 0.5
  },
  "filter": {
    "min_cutoff_hz": 3,
    "beta": 2,
    "derivative_cutoff_hz": 1,
    "reset_gap_s": 0.15
  },
  "timing": {
    "velocity_max_gap_s": 0.12,
    "lookup_max_age_s": 0.16
  },
  "ballistics": {
    "search_window_s": 1.8,
    "min_observations": 6,
    "ransac_trials": 1800,
    "random_seed": 1729,
    "min_residual_px": 3,
    "residual_height_fraction": 0.015,
    "manual_min_span_s": 0.2,
    "auto_min_span_s": 0.35,
    "manual_min_separation_s": 0.06,
    "wrist_gate_diag_fraction": 0.12,
    "min_support_fraction": 0.35,
    "auto_min_rise_height_fraction": 0.05,
    "auto_max_initial_gap_s": 0.25
  },
  "shot_candidates": {
    "max_gap_s": 0.28,
    "min_high_duration_s": 0.12,
    "min_separation_s": 2.5,
    "start_lead_s": 1,
    "drive_lead_s": 0.35,
    "release_offset_s": 0.08,
    "end_tail_s": 1.2,
    "wrist_margin_norm": 0.035
  },
  "ball_tracking": {
    "enabled": true,
    "model": {
      "name": "EfficientDet-Lite2 float16 (COCO sports ball)",
      "url": "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite2/float16/1/efficientdet_lite2.tflite",
      "sha256": "5d4ebec1029bc9907aeadb9e7b4ac9cb1da6a19d01ad375210a9ae18ba173302"
    },
    "score_threshold": 0.2,
    "start_score": 0.3,
    "ambiguity_margin": 0.1,
    "max_gap_s": 0.18,
    "gate_diag_fraction": 0.035,
    "max_speed_diag_s": 2,
    "max_diameter_fraction": 0.2,
    "max_crop_side_px": 1280,
    "motion": {
      "enabled": true,
      "color": "white_or_orange",
      "background_frames": 9,
      "max_side_px": 800,
      "difference_threshold": 28,
      "min_diameter_fraction": 0.012,
      "max_diameter_fraction": 0.09
    }
  },
  "features": {
    "waveform_points": 51,
    "interpolation_max_gap_s": 0.12,
    "min_valid_fraction": 0.8,
    "min_valid_samples": 3
  }
};
