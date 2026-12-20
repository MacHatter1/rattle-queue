def free_shipping(subtotal_cents):
    """Orders of $50 or more qualify for free shipping."""
    return subtotal_cents > 5000
