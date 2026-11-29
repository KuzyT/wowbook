local ns = {}
local loaded = loadfile(arg[1])
assert(loaded, "Player module is missing")
loaded("WoWBook", ns)

local now, starts, stops, fail = 0, {}, {}, false
local player = ns.NewPlayer({0, 5, 10, 12}, function() return now end,
    function(index)
        if fail then return nil end
        starts[#starts + 1] = index
        return #starts
    end,
    function(handle) stops[#stops + 1] = handle end, 0)

player:Update(true)
player:Update(false)
assert(#starts == 0, "CatQuest must not start a paused book")
now = 1
player:Update(false)
player:Toggle()
assert(starts[1] == 1)
now = 4
player:Update(true)
assert(stops[1] == 1 and player:Position() == 3 and player.requested)
now = 5
player:Update(false)
assert(#starts == 1, "Wait for the gap between CatQuest lines")
now = 5.2
player:Update(true)
now = 6
player:Update(false)
now = 6.5
player:Update(false)
assert(starts[2] == 1 and player:Position() == 0, "Resume from the same fragment")
now = 11.5
player:Update(false)
assert(starts[3] == 2 and player:Position() == 5)
player:Update(true)
player:Toggle()
now = 12
player:Update(false)
now = 13
player:Update(false)
assert(#starts == 3 and not player.requested, "Manual pause cancels automatic resume")
player:Seek(11.9)
assert(player:Position() == 10)
player:Toggle()
assert(starts[4] == 3)
now = 16
player:Update(false)
assert(not player.requested and player:Position() == 12)
fail = true
player:Toggle()
assert(player.failed and not player.requested, "A missing fragment must stop playback")
print("PASS player pause, resume, seek, end and missing audio")
