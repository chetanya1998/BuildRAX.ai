import type { CaseStudy } from "./model";

export const marketplaceStudies = [
  {
    id: "uber", name: "Uber", category: "Marketplaces",
    summary: "Follow a ride from the initial fare estimate to driver matching, pickup, trip tracking, and settlement.",
    tradeoff: "Driver location and ETA can lag briefly. Assignment and fare state need stronger guarantees so two drivers cannot win the same trip and retries cannot create two charges.",
    evidence: "Uber Engineering describes the shared fulfillment model, regional failure domains, and the H3 grid. The diagram uses those ideas to model a rider and driver journey.",
    sources: [
      ["Uber Engineering · Fulfillment platform", "https://www.uber.com/us/en/blog/fulfillment-platform-rearchitecture/"],
      ["Uber Engineering · H3 geospatial indexing", "https://www.uber.com/us/en/blog/h3/"],
      ["Uber Engineering · Rider app architecture", "https://www.uber.com/gb/en/blog/new-rider-app-architecture/"],
      ["Uber Engineering · Driver app in RIBs", "https://www.uber.com/qa/en/blog/driver-app-ribs-architecture/"],
    ],
    columns: [
      [["rider", "mobile-app", "Rider app"], ["driver", "mobile-app", "Driver app"]],
      [["edge", "api-gateway", "Trip API"], ["location", "event-stream", "Location stream"]],
      [["quote", "microservice", "Fare and ETA"], ["dispatch", "microservice", "Driver matching"], ["trip", "backend-service", "Trip lifecycle"], ["charge", "backend-service", "Fare settlement"]],
      [["geo", "key-value-store", "Nearby drivers"], ["rides", "relational-database", "Trip records"], ["events", "pub-sub-topic", "Trip updates"], ["ledger", "relational-database", "Payment ledger"]],
    ],
    features: [
      ["Request and match a ride", "The rider asks for a ride. The matching service looks for eligible nearby drivers and offers a trip.", "An accepted offer is recorded against one trip and one driver.", [
        ["rider", "edge", "http-rest", "Request a ride"], ["edge", "dispatch", "http-rest", "Find a driver"], ["dispatch", "geo", "database-read-write", "Look up eligible nearby drivers"], ["dispatch", "driver", "websocket", "Offer the trip and receive acceptance", "bidirectional"], ["dispatch", "trip", "http-rest", "Reserve the accepted assignment"], ["trip", "rides", "database-read-write", "Record the assigned driver"],
      ]],
      ["Estimate fare and pickup time", "The rider enters pickup and destination. Pricing and routing estimate the cost and wait before the rider confirms.", "The app shows a fare estimate and pickup time that can expire as conditions change.", [
        ["rider", "edge", "http-rest", "Request a fare estimate"], ["edge", "quote", "http-rest", "Estimate price and pickup time"], ["quote", "geo", "database-read-write", "Read nearby supply and route inputs"],
      ]],
      ["Track the driver", "Driver phones report new positions. The system turns them into rider updates and refreshed pickup estimates.", "An active rider sees progress even when location readings arrive late or out of order.", [
        ["driver", "location", "event-stream", "Send location samples"], ["location", "geo", "event-stream", "Refresh driver positions"], ["location", "quote", "event-stream", "Refresh estimated arrival"], ["quote", "events", "pub-sub", "Publish rider-facing ETA"], ["events", "rider", "websocket", "Update the live trip view"],
      ]],
      ["Manage pickup and trip state", "Driver and rider actions update a shared trip record from assignment through pickup, completion, or cancellation.", "Both apps converge on the same status after reconnecting.", [
        ["driver", "edge", "http-rest", "Confirm pickup or drop-off"], ["edge", "trip", "http-rest", "Check the requested trip transition"], ["trip", "rides", "database-read-write", "Save the new trip status"], ["trip", "events", "pub-sub", "Publish the status change"], ["events", "rider", "websocket", "Update the live trip view"],
      ]],
      ["Charge and issue a receipt", "A completed trip triggers billing. Settlement records what was collected and what the driver is owed.", "The rider has one traceable charge and a receipt for the completed trip.", [
        ["trip", "events", "pub-sub", "Publish trip completion"], ["events", "charge", "async-message", "Calculate and collect the final fare"], ["charge", "ledger", "database-read-write", "Record charge and earnings by trip"], ["charge", "rider", "websocket", "Show the receipt"],
      ]],
    ],
  },
  {
    id: "airbnb", name: "Airbnb", category: "Marketplaces",
    summary: "Explore search, availability, reservations, payments, guest and host messaging, and post-stay reviews.",
    tradeoff: "A fast search index can show a home that just became unavailable. Recheck dates using the booking calendar before confirming a reservation.",
    evidence: "Airbnb’s engineering write-up explains embedding-based search retrieval. Airbnb Help documents the customer-facing search and booking behavior.",
    sources: [
      ["Airbnb Engineering · Embedding-based search", "https://airbnb.tech/ai-ml/embedding-based-retrieval-for-airbnb-search/"],
      ["Airbnb Help · How search results work", "https://www.airbnb.ae/help/article/39"],
      ["Airbnb Help · Booking a home", "https://www.airbnb.com/help/article/85"],
    ],
    columns: [
      [["guest", "browser", "Guest app"], ["host", "browser", "Host dashboard"]],
      [["edge", "api-gateway", "Stay API"]],
      [["search", "retrieval-service", "Listing search"], ["booking", "backend-service", "Reservations"], ["payments", "backend-service", "Payments and payouts"], ["messages", "backend-service", "Guest–host messaging"], ["reviews", "backend-service", "Reviews"]],
      [["index", "vector-database", "Search index"], ["calendar", "relational-database", "Availability calendar"], ["ledger", "relational-database", "Booking ledger"], ["inbox", "relational-database", "Conversation store"], ["ratings", "relational-database", "Review records"]],
    ],
    features: [
      ["Search for a stay", "The guest supplies dates, location, and preferences. Search retrieves candidates and ranks useful matches.", "The guest sees a set of listings that can be narrowed before opening a listing.", [
        ["guest", "edge", "http-rest", "Look for a stay"], ["edge", "search", "http-rest", "Find and rank relevant listings"], ["search", "index", "vector-retrieval", "Retrieve candidate homes"],
      ]],
      ["Manage listing availability", "A host opens or blocks dates. Search can pick up the change separately while reservations check the calendar directly.", "New reservations honor the authoritative calendar even before search catches up.", [
        ["host", "edge", "http-rest", "Update availability"], ["edge", "booking", "http-rest", "Validate the listing and date range"], ["booking", "calendar", "database-read-write", "Save blocked and available dates"], ["booking", "index", "event-stream", "Refresh indexed availability"],
      ]],
      ["Reserve nights", "For an instant booking or an accepted request, the booking workflow checks that the stay is still available and claims those nights.", "The guest gets a confirmation or a clear failure if the dates are no longer available.", [
        ["guest", "edge", "http-rest", "Request a reservation"], ["edge", "booking", "http-rest", "Check booking rules"], ["booking", "calendar", "database-read-write", "Claim the requested nights"], ["booking", "ledger", "database-read-write", "Save reservation and status"],
      ]],
      ["Collect and pay out", "The booking creates payment work. Refunds and host payouts update the financial record as the stay changes.", "The booking has a traceable payment history and the host can see payout status.", [
        ["booking", "payments", "async-message", "Request charge, refund, or payout"], ["payments", "ledger", "database-read-write", "Reconcile financial events"], ["payments", "host", "http-rest", "Make payout status available"],
      ]],
      ["Message the host", "Guests and hosts use a conversation tied to the listing or reservation to ask questions and coordinate arrival.", "Both parties see durable conversation history and new replies.", [
        ["guest", "edge", "http-rest", "Send a message"], ["edge", "messages", "http-rest", "Check conversation membership"], ["messages", "inbox", "database-read-write", "Store the message"], ["messages", "host", "websocket", "Show the new message"],
      ]],
      ["Review a stay", "After the stay, the review workflow checks booking eligibility before accepting feedback.", "Published feedback can appear on listing and profile surfaces after policy checks.", [
        ["guest", "edge", "http-rest", "Submit a stay review"], ["edge", "reviews", "http-rest", "Check author and submission window"], ["reviews", "ledger", "database-read-write", "Verify the completed reservation"], ["reviews", "ratings", "database-read-write", "Save review and publication state"],
      ]],
    ],
  },
  {
    id: "zomato", name: "Zomato", category: "Marketplaces",
    summary: "Follow food discovery, menu and cart validation, restaurant acceptance, delivery assignment, and live tracking.",
    tradeoff: "A cart can become stale as item availability changes. Revalidate before checkout, then forecast delivery while the restaurant and courier work in parallel.",
    evidence: "Zomato’s ETA write-up describes the delivery-time estimation problem. Eternal’s overview describes its three-sided food delivery marketplace and dispatch optimization.",
    sources: [
      ["Zomato · Estimating delivery times", "https://www.zomato.com/blog/the-accurate-eta-to-customer-satisfaction-part-one/"],
      ["Eternal · Company and food delivery overview", "https://b.zmtcdn.com/investor-relations/Eternal_Company_Overview_October_2026.pdf"],
    ],
    columns: [
      [["customer", "mobile-app", "Customer app"], ["restaurant", "mobile-app", "Restaurant console"], ["courier", "mobile-app", "Delivery partner app"]],
      [["edge", "api-gateway", "Food ordering API"], ["updates", "event-stream", "Order and location updates"]],
      [["discovery", "retrieval-service", "Restaurant discovery"], ["order", "backend-service", "Cart and order"], ["dispatch", "microservice", "Courier dispatch and ETA"], ["payment", "backend-service", "Payments and refunds"]],
      [["menus", "relational-database", "Menus and availability"], ["orders", "relational-database", "Order records"], ["zones", "key-value-store", "Delivery zones"], ["receipts", "relational-database", "Payment records"]],
    ],
    features: [
      ["Find nearby food", "The app uses the delivery address to find restaurants that serve the area and show relevant menus.", "The diner sees options they can consider for their address.", [
        ["customer", "edge", "http-rest", "Search for nearby restaurants"], ["edge", "discovery", "http-rest", "Filter and rank restaurant options"], ["discovery", "menus", "database-read-write", "Read open restaurants and menus"], ["discovery", "zones", "database-read-write", "Check delivery coverage"],
      ]],
      ["Place an order", "Checkout validates menu prices and availability before recording the order and coordinating payment.", "A payable order is recorded with its own status and item details.", [
        ["customer", "edge", "http-rest", "Submit the cart"], ["edge", "order", "http-rest", "Validate items and delivery address"], ["order", "menus", "database-read-write", "Recheck stock and prices"], ["order", "payment", "http-rest", "Request payment authorization"], ["order", "orders", "database-read-write", "Record the order"],
      ]],
      ["Accept and prepare food", "The restaurant accepts the order and updates its preparation status so a courier can be scheduled to arrive near readiness.", "Customer and delivery operations can see the kitchen’s most recent status.", [
        ["order", "restaurant", "websocket", "Send the order to the kitchen"], ["restaurant", "updates", "event-stream", "Report accepted, preparing, or ready"], ["updates", "order", "event-stream", "Apply the kitchen update"], ["order", "orders", "database-read-write", "Save the preparation status"],
      ]],
      ["Assign and track delivery", "The dispatch workflow looks for a nearby partner, then combines their movement with preparation progress to refresh the arrival estimate.", "The diner sees the latest delivery status and estimated arrival.", [
        ["updates", "dispatch", "event-stream", "Read prep and location progress"], ["dispatch", "zones", "database-read-write", "Find partners near the pickup"], ["dispatch", "courier", "websocket", "Send a pickup offer"], ["courier", "updates", "event-stream", "Report location and delivery milestones"], ["dispatch", "customer", "websocket", "Update arrival time and tracking"],
      ]],
      ["Resolve cancellations and refunds", "The order workflow checks how far the kitchen and delivery partner have progressed before making a refund decision.", "Order status and payment records show what was cancelled and what was refunded.", [
        ["customer", "edge", "http-rest", "Ask to cancel or resolve a problem"], ["edge", "order", "http-rest", "Check eligibility against order status"], ["order", "payment", "http-rest", "Request the approved refund"], ["payment", "receipts", "database-read-write", "Record the refund result"],
      ]],
    ],
  },
  {
    id: "uber-eats", name: "Uber Eats", category: "Marketplaces",
    summary: "Explore restaurant search and the three-sided handoff among eaters, merchants, and couriers.",
    tradeoff: "Assigning a courier too early increases waiting at the restaurant. Assigning too late can leave food sitting and push delivery past the estimate.",
    evidence: "Uber Engineering describes Eats search and the shared fulfillment platform. This study models a selected restaurant order journey.",
    sources: [
      ["Uber Engineering · Eats search pipeline", "https://www.uber.com/in/en/blog/uber-eats-search-pipeline/"],
      ["Uber Engineering · Fulfillment platform", "https://www.uber.com/us/en/blog/fulfillment-platform-rearchitecture/"],
      ["Uber Eats · Order management guide", "https://mx-static.uber.com/docs/Uber_Eats_Orders_Training_Guide_USC_2021.pdf"],
    ],
    columns: [
      [["eater", "mobile-app", "Eater app"], ["merchant", "mobile-app", "Merchant tablet"], ["courier", "mobile-app", "Courier app"]],
      [["edge", "api-gateway", "Eats API"], ["events", "event-stream", "Fulfillment events"]],
      [["search", "retrieval-service", "Store and item search"], ["order", "backend-service", "Order state"], ["dispatch", "microservice", "Courier offers and batching"], ["billing", "backend-service", "Checkout and billing"]],
      [["menu", "relational-database", "Store and menu data"], ["orders", "relational-database", "Order history"], ["geo", "key-value-store", "Courier availability"], ["ledger", "relational-database", "Settlement ledger"]],
    ],
    features: [
      ["Discover food and stores", "Search combines the delivery address with the diner’s query to retrieve available stores and relevant items.", "The app returns a ranked selection of nearby food options.", [
        ["eater", "edge", "http-rest", "Search stores or dishes"], ["edge", "search", "http-rest", "Retrieve and rank candidates"], ["search", "menu", "database-read-write", "Read menu and store eligibility"],
      ]],
      ["Check out and accept an order", "The order service checks the cart, coordinates payment, and sends the order to the merchant to accept.", "The merchant and diner can see whether the kitchen accepted the order.", [
        ["eater", "edge", "http-rest", "Submit the order"], ["edge", "order", "http-rest", "Validate cart and fees"], ["order", "billing", "http-rest", "Authorize the order total"], ["order", "merchant", "websocket", "Send the order and receive acceptance", "bidirectional"], ["order", "orders", "database-read-write", "Record the merchant decision"],
      ]],
      ["Offer and batch nearby pickups", "Dispatch considers courier location and promised delivery times before offering a single pickup or grouping compatible deliveries.", "A courier gets an offer with a pickup and delivery plan.", [
        ["merchant", "events", "event-stream", "Report kitchen readiness"], ["events", "dispatch", "event-stream", "Recalculate pickup timing"], ["dispatch", "geo", "database-read-write", "Find eligible nearby couriers"], ["dispatch", "courier", "websocket", "Offer compatible stops"],
      ]],
      ["Track delivery and settle", "The courier reports milestones. Order state feeds the customer view and the completed delivery starts settlement.", "The customer sees delivery confirmation and payment entries can be reconciled.", [
        ["courier", "events", "event-stream", "Report progress and drop-off"], ["events", "order", "event-stream", "Update the delivery lifecycle"], ["order", "eater", "websocket", "Show status and delivery confirmation"], ["order", "billing", "async-message", "Settle the completed order"], ["billing", "ledger", "database-read-write", "Record charges and payouts"],
      ]],
    ],
  },
  {
    id: "rapido", name: "Rapido", category: "Marketplaces",
    summary: "Model bike, auto, and cab bookings with Captain offers, live status, trip safety, and fare handling.",
    tradeoff: "Matching needs local vehicle availability, but fare collection and service rules can vary by region and ride type. Keep those rules separate from the assignment workflow.",
    evidence: "Rapido’s public safety guidance and terms describe rider and Captain behavior. The underlying service design is inferred from those public workflows.",
    sources: [
      ["Rapido · Rider safety", "https://rapido.bike/Safety"],
      ["Rapido · Terms and fare handling", "https://www.rapido.bike/Terms"],
      ["Rapido · Captain app", "https://play.google.com/store/apps/details?id=com.rapido.rider"],
    ],
    columns: [
      [["rider", "mobile-app", "Rider app"], ["captain", "mobile-app", "Captain app"]],
      [["edge", "api-gateway", "Ride API"], ["events", "event-stream", "Trip updates"]],
      [["match", "microservice", "Vehicle matching"], ["trip", "backend-service", "Trip workflow"], ["safety", "backend-service", "Safety support"], ["fare", "backend-service", "Fare rules"]],
      [["supply", "key-value-store", "Captain availability"], ["rides", "relational-database", "Ride records"], ["cases", "relational-database", "Safety cases"], ["payments", "relational-database", "Fare records"]],
    ],
    features: [
      ["Choose and book a vehicle", "A rider picks a ride type and a pickup point. Matching looks for a nearby Captain with a compatible vehicle.", "One accepted Captain is assigned to the rider’s trip.", [
        ["rider", "edge", "http-rest", "Request bike, auto, or cab"], ["edge", "match", "http-rest", "Find eligible Captains"], ["match", "supply", "database-read-write", "Look up available vehicles nearby"], ["match", "captain", "websocket", "Offer the ride and receive acceptance", "bidirectional"], ["match", "trip", "http-rest", "Record the accepted assignment"],
      ]],
      ["Track pickup and completion", "Progress from the Captain updates the rider’s trip view and the saved ride history.", "The rider can follow progress and see that the trip completed.", [
        ["captain", "events", "event-stream", "Report progress and location"], ["events", "trip", "event-stream", "Apply the ride update"], ["trip", "rides", "database-read-write", "Save ride status"], ["trip", "rider", "websocket", "Show pickup and completion status"],
      ]],
      ["Open a safety case", "A rider can report a problem while the ride details are still available to the support workflow.", "Support receives a case tied to the rider, Captain, and recent trip status.", [
        ["rider", "edge", "http-rest", "Request safety support"], ["edge", "safety", "http-rest", "Attach active trip details"], ["safety", "rides", "database-read-write", "Read trip context"], ["safety", "cases", "database-read-write", "Record the report for follow-up"],
      ]],
      ["Handle the fare", "The trip workflow applies the fare rules for the ride and region, including who collects the payment.", "The parties see the fare and applicable collection method.", [
        ["trip", "fare", "http-rest", "Apply local fare rules"], ["fare", "payments", "database-read-write", "Record amount and collection method"], ["fare", "rider", "websocket", "Show the trip fare"],
      ]],
    ],
  },
] satisfies readonly CaseStudy[];
