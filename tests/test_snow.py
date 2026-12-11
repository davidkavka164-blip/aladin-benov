"""Regression tests: python -m unittest discover -s tests."""
import json
import unittest
from datetime import datetime
from pathlib import Path
from unittest.mock import patch

from tools import build_forecast as forecast


class PrecipitationTests(unittest.TestCase):
    def test_chmi_totals_and_missing_snow(self):
        def read(_url, field):
            if field == "snowfall":
                return {h: 1.0 if h == 1 else 2.0 for h in range(1, 73)}
            if field == "precipitation":
                return {h: 2.0 * h for h in range(1, 73)}
            return dict.fromkeys(range(73), 10.0)

        files = {f: f for f in forecast.CHMI_FIELDS}
        with patch.object(forecast, "read_chmi_field", side_effect=read):
            data = forecast.load_chmi("test", {**files, "snowfall": "snowfall"})
            self.assertEqual(data["snowfall"][:4], [0.0, 1.0, 1.0, 0.0])
            self.assertEqual(data["precipitation"][:4], [0.0, 2.0, 2.0, 2.0])
            no_snow = forecast.load_chmi("test", files)
            self.assertIsNone(no_snow["snowfall"][1])
            self.assertEqual(no_snow["precipitation"], data["precipitation"])

    def test_ecmwf_intervals_and_boundary(self):
        payload = json.loads(Path("data/forecast.json").read_text())
        chmi = {key: items[:73] for key, items in payload["hourly"].items()}
        chmi["snowfall"] = [5.0] * 73
        ecmwf = {}
        for step in forecast.ECMWF_STEPS:
            i = min(step, 168)
            fields = ["temperature_2m", "relative_humidity_2m", "pressure_msl",
                      "wind_gusts_10m", "cloud_cover", "cloud_cover_low",
                      "cloud_cover_mid", "cloud_cover_high"]
            ecmwf[step] = {k: payload["hourly"][k][i] for k in fields}
            ecmwf[step].update(wind_u=1.0, wind_v=2.0,
                               precipitation_total_mm=2 * step,
                               snowfall_total_mm=float(step))
        ecmwf[78]["snowfall_total_mm"] = None
        d = forecast.merge_forecasts(datetime.fromisoformat(payload["run_utc"]), chmi, ecmwf)
        self.assertEqual(d["snowfall"][72:82], [5.0, 1.0, 1.0, 1.0] + [None] * 6)
        self.assertEqual(d["precipitation"][73:82], [2.0] * 9)
        self.assertEqual(d["snowfall"][145:151], [1.0] * 6)
        self.assertTrue(all(len(row) == 169 for row in d.values()))


if __name__ == "__main__":
    unittest.main()
