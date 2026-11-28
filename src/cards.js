// Flag Rush card bank: red flags in a short record. a = true means the record SHOWS the red flag.
// Cards come in pairs [flag, near miss] built on the same vendor or role, so the fields must be read.
// Every card carries the context needed to decide (ctx), three rows, and a one-line why.
// All vendors, roles, IDs and figures are fictional.
var FR_PATTERNS = (function () {
  function pairs(list, make) { var out = []; list.forEach(function (p) { out.push(make(p[0], true), make(p[1], false)); }); return out; }

  // ---- 1. Just under the limit -------------------------------------------------------------
  // [limit, vendor, description, amount, why]
  var limit = pairs([
    [["$5,000", "Harlow Supply", "Office chairs", "$4,990.00", "$10 under the $5,000 limit."], ["$5,000", "Harlow Supply", "Office chairs", "$3,120.00", "$1,880 under the limit. Nowhere near it."]],
    [["$5,000", "Tern Logistics", "Courier contract", "$4,960.00", "$40 under the $5,000 limit."], ["$5,000", "Tern Logistics", "Courier contract", "$5,240.00", "Over the limit, so it goes to approval."]],
    [["$10,000", "Pine Street Print", "Annual report", "$9,985.00", "$15 under the $10,000 limit."], ["$10,000", "Pine Street Print", "Annual report", "$6,400.00", "$3,600 under the limit. Nowhere near it."]],
    [["$10,000", "Alder IT Services", "Laptop refresh", "$9,940.00", "$60 under the $10,000 limit."], ["$10,000", "Alder IT Services", "Laptop refresh", "$10,450.00", "Over the limit, so it goes to approval."]],
    [["$2,500", "Marlow Catering", "Client lunch", "$2,495.00", "$5 under the $2,500 limit."], ["$2,500", "Marlow Catering", "Client lunch", "$1,499.00", "$1,001 under the limit. The 99 means nothing."]],
    [["$2,500", "Kestrel Travel", "Team flights", "$2,480.00", "$20 under the $2,500 limit."], ["$2,500", "Kestrel Travel", "Team flights", "$2,999.00", "Over the limit, so it goes to approval."]],
    [["$25,000", "Wren Consulting", "Process review", "$24,880.00", "$120 under the $25,000 limit."], ["$25,000", "Wren Consulting", "Process review", "$19,999.00", "$5,001 under the limit. The 999 means nothing."]],
    [["$25,000", "Ostler Fitout", "Meeting room refit", "$24,990.00", "$10 under the $25,000 limit."], ["$25,000", "Ostler Fitout", "Meeting room refit", "$25,300.00", "Over the limit, so it goes to approval."]],
    [["$1,000", "Brightside Signs", "Lobby signage", "$995.00", "$5 under the $1,000 limit."], ["$1,000", "Brightside Signs", "Lobby signage", "$599.99", "$400 under the limit. The 99s mean nothing."]],
    [["$1,000", "Dunmore Florist", "Reception flowers", "$992.00", "$8 under the $1,000 limit."], ["$1,000", "Dunmore Florist", "Reception flowers", "$450.00", "$550 under the limit. Nowhere near it."]],
    [["$50,000", "Calloway Software", "License renewal", "$49,850.00", "$150 under the $50,000 limit."], ["$50,000", "Calloway Software", "License renewal", "$41,000.00", "$9,000 under the limit. Nowhere near it."]],
    [["$5,000", "Fenwick Training", "Workshop fee", "$4,975.00", "$25 under the $5,000 limit."], ["$5,000", "Fenwick Training", "Workshop fee", "$4,099.00", "$901 under the limit. The 99 means nothing."]]
  ], function (c, a) { return { ctx: "Approval limit: " + c[0], rows: [["Vendor", c[1]], ["For", c[2]], ["Amount", c[3]]], a: a, why: c[4] }; });

  // ---- 2. Duplicate entry ------------------------------------------------------------------
  // earlier entry is [vendor, invoice, amount]; card is [vendor, invoice, amount, why]
  function dup(prev, list) {
    return pairs([list], function (c, a) { return { ctx: "Earlier: " + prev.join(", "), rows: [["Vendor", c[0]], ["Invoice", c[1]], ["Amount", c[2]]], a: a, why: c[3] }; });
  }
  var REP = "Vendor, invoice number and amount all repeat.";
  var duplicate = [].concat(
    dup(["Corvid Freight", "INV-2217", "$1,840.00"], [["Corvid Freight", "INV-2217", "$1,840.00", REP], ["Corvid Freight", "INV-2302", "$1,840.00", "New invoice number. Same amount is just a regular bill."]]),
    dup(["Marlow Catering", "INV-0914", "$612.50"], [["Marlow Catering", "INV-0914", "$612.50", REP], ["Marlow Catering", "INV-0941", "$612.50", "0941 is not 0914. A different invoice."]]),
    dup(["Alder IT Services", "INV-7730", "$3,300.00"], [["Alder IT Services", "INV-7730", "$3,300.00", REP], ["Alder IT Services", "INV-7731", "$3,300.00", "Next invoice in the series. A regular bill."]]),
    dup(["Tern Logistics", "INV-5108", "$947.20"], [["Tern Logistics", "INV-5108", "$947.20", REP], ["Tern Logistics", "INV-5180", "$947.20", "5180 is not 5108. A different invoice."]]),
    dup(["Pine Street Print", "INV-3362", "$2,115.00"], [["Pine Street Print", "INV-3362", "$2,115.00", REP], ["Pine Street Print", "INV-3410", "$2,115.00", "New invoice number. Same amount is just a regular bill."]]),
    dup(["Kestrel Travel", "INV-8041", "$1,276.80"], [["Kestrel Travel", "INV-8041", "$1,276.80", REP], ["Kestrel Travel", "INV-8014", "$1,276.80", "8014 is not 8041. A different invoice."]]),
    dup(["Harlow Supply", "INV-1196", "$438.00"], [["Harlow Supply", "INV-1196", "$438.00", REP], ["Harlow Supply", "INV-1244", "$438.00", "New invoice number. Same amount is just a regular bill."]]),
    dup(["Wren Consulting", "INV-6625", "$8,500.00"], [["Wren Consulting", "INV-6625", "$8,500.00", REP], ["Wren Consulting", "INV-6652", "$8,500.00", "6652 is not 6625. A different invoice."]]),
    dup(["Calloway Software", "INV-4409", "$7,200.00"], [["Calloway Software", "INV-4409", "$7,200.00", REP], ["Calloway Software", "INV-4521", "$7,200.00", "New invoice number. Same amount is just a regular bill."]]),
    dup(["Ostler Fitout", "INV-9053", "$5,625.00"], [["Ostler Fitout", "INV-9053", "$5,625.00", REP], ["Ostler Fitout", "INV-9035", "$5,625.00", "9035 is not 9053. A different invoice."]]),
    dup(["Brightside Signs", "INV-2780", "$389.90"], [["Brightside Signs", "INV-2780", "$389.90", REP], ["Brightside Signs", "INV-2870", "$389.90", "2870 is not 2780. A different invoice."]]),
    dup(["Fenwick Training", "INV-1508", "$1,950.00"], [["Fenwick Training", "INV-1508", "$1,950.00", REP], ["Fenwick Training", "INV-1612", "$1,950.00", "New invoice number. Same amount is just a regular bill."]])
  );

  // ---- 3. Outside the period ---------------------------------------------------------------
  // [period, vendor, posted date, amount, why]
  var period = pairs([
    [["February 20 to March 19", "Harlow Supply", "March 24", "$1,210.00", "March 24 is after the March 19 cutoff."], ["February 20 to March 19", "Harlow Supply", "March 12", "$1,210.00", "March 12 is before the March 19 cutoff."]],
    [["February 20 to March 19", "Tern Logistics", "February 14", "$860.40", "February 14 is before the February 20 start."], ["February 20 to March 19", "Tern Logistics", "February 27", "$860.40", "February 27 is inside the period."]],
    [["April 1 to June 30", "Pine Street Print", "July 1", "$3,075.00", "July 1 is one day after the period ends."], ["April 1 to June 30", "Pine Street Print", "May 30", "$3,075.00", "May sits between April and June."]],
    [["April 1 to June 30", "Alder IT Services", "March 31", "$2,640.00", "March 31 is one day before the period starts."], ["April 1 to June 30", "Alder IT Services", "May 14", "$2,640.00", "May sits between April and June."]],
    [["October 1 to December 31", "Kestrel Travel", "January 3", "$1,988.00", "January 3 is after the period ends."], ["October 1 to December 31", "Kestrel Travel", "November 19", "$1,988.00", "November sits between October and December."]],
    [["October 1 to December 31", "Marlow Catering", "September 30", "$745.00", "September 30 is one day before the period starts."], ["October 1 to December 31", "Marlow Catering", "October 1", "$745.00", "October 1 is the first day of the period."]],
    [["January 1 to March 31", "Wren Consulting", "April 1", "$6,300.00", "April 1 is one day after the period ends."], ["January 1 to March 31", "Wren Consulting", "February 14", "$6,300.00", "February sits between January and March."]],
    [["July 1 to September 30", "Ostler Fitout", "June 29", "$4,410.00", "June 29 is before the period starts."], ["July 1 to September 30", "Ostler Fitout", "August 8", "$4,410.00", "August sits between July and September."]],
    [["March 10 to April 9", "Calloway Software", "April 12", "$5,150.00", "April 12 is three days after the period ends."], ["March 10 to April 9", "Calloway Software", "April 3", "$5,150.00", "April 3 is before the April 9 cutoff."]],
    [["March 10 to April 9", "Brightside Signs", "March 4", "$312.00", "March 4 is before the March 10 start."], ["March 10 to April 9", "Brightside Signs", "March 22", "$312.00", "March 22 is inside the period."]],
    [["June 15 to July 14", "Dunmore Florist", "July 18", "$268.50", "July 18 is after the July 14 cutoff."], ["June 15 to July 14", "Dunmore Florist", "July 9", "$268.50", "July 9 is before the July 14 cutoff."]],
    [["June 15 to July 14", "Fenwick Training", "June 11", "$1,430.00", "June 11 is before the June 15 start."], ["June 15 to July 14", "Fenwick Training", "June 20", "$1,430.00", "June 20 is inside the period."]]
  ], function (c, a) { return { ctx: "Period: " + c[0], rows: [["Vendor", c[1]], ["Posted", c[2]], ["Amount", c[3]]], a: a, why: c[4] }; });

  // ---- 4. Approved their own request -------------------------------------------------------
  // [requester, approver, amount, why]
  var SAME = "The same ID requested and approved it.";
  var self = pairs([
    [["Site manager, ID 4471", "Site manager, ID 4471", "$2,300.00", SAME], ["Site manager, ID 4471", "Site manager, ID 4417", "$2,300.00", "Same title, but 4417 is a different person."]],
    [["Finance analyst, ID 2096", "Acting finance lead, ID 2096", "$870.00", "Different title, same ID 2096. One person."], ["Finance analyst, ID 2096", "Finance analyst, ID 2069", "$870.00", "Same title, but 2069 is a different person."]],
    [["Project lead, ID 5538", "Project lead, ID 5538", "$4,150.00", SAME], ["Project lead, ID 5538", "Project lead, ID 5583", "$4,150.00", "Same title, but 5583 is a different person."]],
    [["Office coordinator, ID 1207", "Interim office lead, ID 1207", "$395.00", "Different title, same ID 1207. One person."], ["Office coordinator, ID 1207", "Operations manager, ID 6042", "$395.00", "A different person approved it."]],
    [["IT administrator, ID 7719", "IT administrator, ID 7719", "$6,800.00", SAME], ["IT administrator, ID 7719", "IT administrator, ID 7791", "$6,800.00", "Same title, but 7791 is a different person."]],
    [["Marketing manager, ID 3364", "Budget owner, ID 3364", "$1,925.00", "Different title, same ID 3364. One person."], ["Marketing manager, ID 3364", "Marketing manager, ID 3346", "$1,925.00", "Same title, but 3346 is a different person."]],
    [["Payroll specialist, ID 8850", "Payroll specialist, ID 8850", "$540.00", SAME], ["Payroll specialist, ID 8850", "Payroll specialist, ID 8805", "$540.00", "Same title, but 8805 is a different person."]],
    [["Procurement officer, ID 6193", "Procurement officer, ID 6193", "$9,400.00", SAME], ["Procurement officer, ID 6193", "Procurement officer, ID 6139", "$9,400.00", "Same title, but 6139 is a different person."]],
    [["Facilities lead, ID 2745", "Facilities lead, ID 2745", "$3,060.00", SAME], ["Facilities lead, ID 2745", "Facilities lead, ID 2754", "$3,060.00", "Same title, but 2754 is a different person."]],
    [["Tax associate, ID 9312", "Budget delegate, ID 9312", "$715.00", "Different title, same ID 9312. One person."], ["Tax associate, ID 9312", "Tax senior manager, ID 1468", "$715.00", "A different person approved it."]],
    [["Team assistant, ID 5076", "Team assistant, ID 5076", "$248.00", SAME], ["Team assistant, ID 5076", "Team assistant, ID 5067", "$248.00", "Same title, but 5067 is a different person."]],
    [["Regional manager, ID 3908", "Regional manager, ID 3908", "$7,550.00", SAME], ["Regional manager, ID 3908", "Regional manager, ID 3980", "$7,550.00", "Same title, but 3980 is a different person."]]
  ], function (c, a) { return { ctx: "Rule: nobody approves their own request", rows: [["Requested", c[0]], ["Approved", c[1]], ["Amount", c[2]]], a: a, why: c[3] }; });

  return [
    { id: "limit", name: "Just under the limit", tell: "The amount is a hair below the approval limit.", hint: "A few dollars under is a flag. Hundreds under, or over, is not.", cards: limit },
    { id: "duplicate", name: "Duplicate entry", tell: "Same vendor, same invoice number, same amount as before.", hint: "Check the invoice number digit by digit.", cards: duplicate },
    { id: "period", name: "Outside the period", tell: "The posting date falls outside the period.", hint: "Check the day as well as the month.", cards: period },
    { id: "self", name: "Approved their own request", tell: "The same person requested and approved it.", hint: "Match the ID, not the job title.", cards: self }
  ];
})();
if (typeof module !== "undefined") module.exports = { FR_PATTERNS: FR_PATTERNS };
