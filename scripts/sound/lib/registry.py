"""Recipes register themselves here: @sound('tank_gun', variants=4, lufs=-14). A recipe gets (r, v): random source and number."""
RECIPES = {}


def sound(key, variants=1, lufs=-16.0, rate=32000, ceiling=0.89, end=0.02, start=0.001, low=28, loop=False):
    def keep(fn):
        RECIPES[key] = dict(fn=fn, variants=variants, lufs=lufs, rate=rate, ceiling=ceiling, end=end, start=start, low=low, loop=loop,
                            module=fn.__module__)
        return fn
    return keep
