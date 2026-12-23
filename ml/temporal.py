"""Stateful verification, reset for each stream or parameter change."""

from collections import deque


class Filter:
    def __init__(
        self, threshold=0.7, mode="votes", m=3, n=5, cooldown=10, persistence=1
    ):
        if not 1 <= m <= n or not 0 <= threshold <= 1:
            raise ValueError("Invalid filter settings")
        self.window = deque(maxlen=n)
        self.mode, self.threshold, self.m, self.cooldown = mode, threshold, m, cooldown
        self.required = max(1, persistence)
        self.streak = 0
        self.active = False
        self.next_start = 0

    def update(self, t, score):
        """Return current state and a single edge at each transition, time in seconds."""
        self.window.append(score)
        mean = sum(self.window) / len(self.window)
        hit = {
            "single": score >= self.threshold,
            "mean": mean >= self.threshold,
            "votes": sum(s >= self.threshold for s in self.window) >= self.m,
        }[self.mode]
        edge = None
        self.streak = self.streak + 1 if hit else 0
        if self.streak >= self.required and not self.active and t >= self.next_start:
            self.active = True
            edge = "start"
        elif self.active and not hit:
            self.active = False
            edge = "end"
            self.next_start = t + self.cooldown
        return dict(active=self.active, edge=edge, mean=mean)


def compare(samples, intervals, duration, **params):
    """Score alerts against supplied non-overlapping onset/end reference intervals."""
    results = {}
    for mode in ["single", "mean", "votes"]:
        f = Filter(mode=mode, **params)
        starts = [t for t, s in samples if f.update(t, s)["edge"] == "start"]
        delays = [
            min(t - a for t in starts if a <= t <= b)
            for a, b in intervals
            if any(a <= t <= b for t in starts)
        ]
        false = sum(not any(a <= t <= b for a, b in intervals) for t in starts)
        results[mode] = dict(
            first=starts[0] if starts else None,
            false_per_hour=false * 3600 / duration,
            recall=len(delays) / len(intervals) if intervals else None,
            delays=delays,
        )
    return results
