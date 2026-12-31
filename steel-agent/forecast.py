"""Choose a one-week demand forecast per SKU from 12 weeks of deliveries."""
import json
import sys

METHODS = {
    "Trung bình 4 tuần": lambda weeks: sum(weeks[-4:]) / 4,
    "Trung bình 8 tuần": lambda weeks: sum(weeks[-8:]) / 8,
    "Tuần trước": lambda weeks: weeks[-1],
}


def forecast(history):
    """Evaluate each method on four weeks using only earlier observations."""
    if len(history) != 12:
        raise ValueError("Expected 12 weeks of history")

    errors = {}
    for name, predict in METHODS.items():
        misses = [abs(predict(history[:i]) - history[i]) for i in range(8, 12)]
        errors[name] = sum(misses) / len(misses)

    best = min(errors, key=errors.get)
    return {
        "method": best,
        "demand": round(METHODS[best](history)),
        "mae": round(errors[best], 1),
    }


if __name__ == "__main__":
    histories = json.load(sys.stdin)
    json.dump({sku: forecast(series) for sku, series in histories.items()}, sys.stdout)
