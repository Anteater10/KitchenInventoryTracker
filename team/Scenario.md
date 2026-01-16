# Scenario: Kitchen Inventory Tracker(KIT)

## Problem Context

Household food waste is a common problem driven less by carelessness and more by lack of visibility and coordination. People forget what they have already purchased, lose track of expiration dates, and make grocery decisions without knowing what food is already at risk of going bad. In shared households, this problem is amplified, as multiple people shop, cook, and store food independently.

Existing solutions often require manual tracking, which is time-consuming and easy to abandon. As a result, usable food is frequently thrown away, increasing household costs and contributing to environmental waste.

## Scenario

Imagine a shared household where groceries are purchased multiple times a week by different members. Receipts are discarded, expiration dates are forgotten, and no single person has a reliable view of what food exists or when it should be used. Items slowly spoil in the fridge or pantry while new groceries are bought unnecessarily.

KIT addresses this problem by using grocery receipts as the primary source of truth for inventory creation. When a user shops for groceries, they scan their receipt using the mobile app. The system extracts purchased items and quantities, records the purchase date, and estimates expiration dates based on ingredient type and typical shelf life.

All detected items are added to a shared household inventory that updates in real time across users. Because automated extraction is imperfect, users can manually correct item names, quantities, or expiration dates at any time. These edits ensure the system remains accurate while minimizing the need for manual entry.

As expiration dates approach, the app identifies at-risk food and proactively suggests recipes that prioritize those ingredients. Users can log food as consumed or discarded, allowing the system to keep inventory up to date and learn household consumption patterns over time.

## Outcome

By anchoring inventory creation to receipt scans, KIT reduces the cognitive burden of tracking groceries while maintaining accuracy through manual overrides. Households gain a shared, up-to-date understanding of what food they have, what should be used soon, and how to make better decisions with existing ingredients.

The result is reduced food waste, improved household coordination, and a clearer understanding of the environmental impact of everyday food choices.

## Why This Matters

This project explores how mobile systems, OCR, shared state, and lightweight intelligence can be combined to address a real-world sustainability problem. Rather than relying on constant user input or complex perception systems, KIT focuses on reliable event-based data and user-in-the-loop corrections to build a practical and scalable solution.
