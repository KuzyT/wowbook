local _, ns = ...

function ns.NewPlayer(bounds, clock, startSound, stopSound, initial)
    local duration = bounds[#bounds]
    local player = {requested = false, cursor = initial}
    local active, started, handle
    local speaking, quietSince = false, nil

    function player:Position()
        if active then
            return math.min(bounds[active + 1], bounds[active] + clock() - started)
        end
        return self.cursor
    end

    function player:IsPlaying()
        return active ~= nil
    end

    function player:Stop()
        self.cursor = self:Position()
        if active then stopSound(handle) end
        active = nil
    end

    local function fragmentAt(position)
        local low, high = 1, #bounds - 1
        while low < high do
            local middle = math.floor((low + high + 1) / 2)
            if bounds[middle] <= position then
                low = middle
            else
                high = middle - 1
            end
        end
        return low
    end

    local function startIfReady()
        if not player.requested or active or speaking or quietSince then return end
        if player.cursor >= duration then
            player.requested = false
            return
        end

        -- shortcut: WoW restarts at the fragment boundary, use sample seeking if the client adds it
        local index = fragmentAt(player.cursor)
        handle = startSound(index)
        if not handle then
            player.failed = true
            player.requested = false
            return
        end
        started = clock()
        active = index
    end

    function player:Toggle()
        self.failed = false
        self.requested = not self.requested
        if self.requested then
            if self.cursor >= duration then self.cursor = 0 end
            startIfReady()
        else
            self:Stop()
        end
    end

    function player:Seek(position)
        self:Stop()
        self.failed = false
        position = math.max(0, position)
        self.cursor = position >= duration and duration or bounds[fragmentAt(position)]
        startIfReady()
    end

    function player:Update(isSpeaking)
        local now = clock()
        if isSpeaking then
            quietSince = nil
            if active then self:Stop() end
        elseif speaking then
            quietSince = now
        elseif quietSince and now - quietSince >= 0.45 then
            quietSince = nil
        end
        speaking = isSpeaking

        if active and now - started >= bounds[active + 1] - bounds[active] then
            self.cursor = bounds[active + 1]
            active = nil
        end
        startIfReady()
    end
    return player
end
