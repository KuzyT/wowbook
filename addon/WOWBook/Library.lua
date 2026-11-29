local _, ns = ...
local seen = {}
local root = "Interface\\AddOns\\"
ns.books = {}

function ns.AddBook(entry, prefix)
    if type(entry) ~= "table" or type(entry.id) ~= "string" or seen[entry.id]
        or not entry.id:match("^[a-f0-9]+$") or #entry.id ~= 32
        or type(entry.title) ~= "string" or entry.title == ""
        or type(entry.bounds) ~= "table" or #entry.bounds < 2 or entry.bounds[1] ~= 0 then return end
    for i = 2, #entry.bounds do
        local bound = entry.bounds[i]
        if type(bound) ~= "number" or not (bound > entry.bounds[i - 1] and bound < math.huge) then return end
    end
    ns.books[#ns.books + 1] = {
        id = entry.id, title = entry.title, bounds = entry.bounds, path = root .. prefix .. entry.id,
        cover = entry.cover == true, demo = prefix == "WOWBook\\Demos\\",
        incoming = type(entry.incoming) == "number" and entry.incoming >= 0 and entry.incoming < math.huge and entry.incoming or nil,
    }
    seen[entry.id] = true
end

function WOWBook_RegisterLibrary(version, entries)
    if version ~= 1 or type(entries) ~= "table" then return end
    for _, entry in ipairs(entries) do
        ns.AddBook(entry, "WOWBook_Library\\Books\\")
    end
end

function ns.Bookmark(book)
    local saved = WoWBookHistory and WoWBookHistory[book.id]
    local position = saved and saved.position
    if position == nil then
        local legacy = (saved and saved.bookmark) or WoWBookBookmark
        if type(legacy) == "string" then
            local id, seconds = legacy:match("^([a-f0-9]+):[a-f0-9]+:([%d.]+)$")
            if id == book.id then position = tonumber(seconds) end
        end
    end
    local applied = saved and saved.incoming
    if book.incoming and book.incoming ~= applied then
        position = math.max(position or 0, book.incoming)
        applied = book.incoming
    end
    position = math.min(math.max(0, position or 0), book.bounds[#book.bounds])
    return position, saved and saved.resume == true and position < book.bounds[#book.bounds], applied
end

function ns.IsSpeaking(settings)
    local state = CatQuestCore and CatQuestCore.state
    if settings.catquest ~= false and state and (state.playing or state.pending) then return true end
    local voice = TalkingHeadFrame and TalkingHeadFrame.voHandle
    return settings.talkingHead ~= false and type(voice) == "number"
        and not (issecretvalue and issecretvalue(voice))
end
