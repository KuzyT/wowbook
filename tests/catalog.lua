local ns = {}
local catalog = assert(loadfile("addon/WOWBook/Library.lua"))
catalog("WOWBook", ns)

local first = "a0000000000000000000000000000000"
local second = "b0000000000000000000000000000000"
local legacy = first .. ":" .. string.rep("0", 32) .. ":2.500000"
WoWBookHistory = {[first] = {bookmark = legacy, resume = true}, [second] = {position = 7}}
WOWBook_RegisterLibrary(1, {
    {id = first, title = "One", bounds = {0, 5, 10}},
    {id = second, title = "Two", bounds = {0, 10, 20}},
    {id = "bad", title = "Invalid", bounds = {0, 1}},
    {id = first, title = "Duplicate", bounds = {0, 1}},
})
assert(#ns.books == 2)
assert(ns.books[1].path == "Interface\\AddOns\\WOWBook_Library\\Books\\" .. first)
local position, resume = ns.Bookmark(ns.books[1])
assert(position == 2.5 and resume)
assert(ns.Bookmark(ns.books[2]) == 7)
local inboundBook = {id = second, bounds = {0, 10, 20}, incoming = 9}
local imported, _, applied = ns.Bookmark(inboundBook)
assert(imported == 9 and applied == 9)
WoWBookHistory[second] = {position = 8, incoming = applied}
assert(ns.Bookmark(inboundBook) == 8, "A previously imported position does not undo a rewind")
assert(ns.Bookmark({id = "new", bounds = {0, 10}}) == 0)
WOWBook_RegisterLibrary(3, {{id = second, title = "Unsupported", bounds = {0, 20}}})
assert(#ns.books == 2)
assert(ns.IsSpeaking({catquest = true}) == false)
CatQuestCore = {state = {playing = true}}
assert(ns.IsSpeaking({}) == true)
assert(ns.IsSpeaking({catquest = false}) == false)
TalkingHeadFrame = {voHandle = 12}
assert(ns.IsSpeaking({catquest = false}) == true)
assert(ns.IsSpeaking({talkingHead = false}) == true)
assert(ns.IsSpeaking({catquest = false, talkingHead = false}) == false)
TalkingHeadFrame.voHandle = nil
assert(ns.IsSpeaking({catquest = false}) == false)
print("PASS catalog, per-book bookmarks and independent dialogue sources")
